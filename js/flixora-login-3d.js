/**
 * FlixoraLogin3D — Three.js + GLTFLoader + AnimationMixer Character Scene
 * Characters:
 *   - Max (mannequin-man.glb): energetic, funny, clumsy
 *   - Mia (mannequin-woman.glb): clever, expressive, playful
 * Attribution: "Character Animations" by vinish.dev (CC BY 4.0)
 */
window.FlixoraLogin3D = (() => {
  let initialized = false;
  let loading = false;
  let failed = false;
  let active = false;
  let rafId = null;

  let scene, camera, renderer, clock;
  let maxChar = null;
  let miaChar = null;
  let affectionSprite = null;

  let seqTimer = null;
  let currentState = 'idle';
  let peekTimer = null;
  let isPeeking = false;
  let affectionEnabled = true;

  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setStatusText(txt) {
    const el = document.getElementById('login3dCaption');
    if (el) el.textContent = txt;
  }

  function buildCharState(gltf, name, startX, targetX, tintHex) {
    const root = gltf.scene;
    root.position.set(startX, 0, 0);
    root.scale.set(1, 1, 1);

    // Subtle accent rim material tint so Max & Mia are visually distinct
    root.traverse(obj => {
      if (obj.isMesh && obj.material) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material.clone) {
          obj.material = obj.material.clone();
          if (obj.material.emissive) {
            obj.material.emissive.setHex(tintHex);
            obj.material.emissiveIntensity = 0.14;
          }
        }
      }
    });

    const mixer = new THREE.AnimationMixer(root);
    const clips = {};
    (gltf.animations || []).forEach(c => {
      clips[c.name] = mixer.clipAction(c);
    });

    const bones = {
      head: root.getObjectByName('mixamorig:Head'),
      spine: root.getObjectByName('mixamorig:Spine2'),
      lArm: root.getObjectByName('mixamorig:LeftArm'),
      lFore: root.getObjectByName('mixamorig:LeftForeArm'),
      rArm: root.getObjectByName('mixamorig:RightArm'),
      rFore: root.getObjectByName('mixamorig:RightForeArm')
    };

    return {
      name,
      root,
      mixer,
      clips,
      activeAction: null,
      bones,
      targetX,
      baseY: 0,
      targetRotY: 0,
      poseMode: 'normal', // 'normal' | 'coverEyes' | 'peek' | 'bump' | 'curious' | 'disappointed'
      poseBlend: 0
    };
  }

  function playClip(charObj, clipName, loopOnce = false, fade = 0.22) {
    if (!charObj) return;
    const next = charObj.clips[clipName] || charObj.clips['Idle'];
    if (!next || charObj.activeAction === next) return;
    if (charObj.activeAction) {
      charObj.activeAction.fadeOut(fade);
    }
    next.reset();
    next.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    next.clampWhenFinished = loopOnce;
    next.fadeIn(fade).play();
    charObj.activeAction = next;
  }

  function applyProceduralBones(charObj, t) {
    if (!charObj || reducedMotion()) return;
    const b = charObj.bones;
    // Smoothly blend procedural offsets on top of AnimationMixer
    if (charObj.poseMode === 'coverEyes') {
      if (b.lArm) b.lArm.rotation.x = THREE.MathUtils.lerp(b.lArm.rotation.x, -1.35, 0.25);
      if (b.lFore) b.lFore.rotation.x = THREE.MathUtils.lerp(b.lFore.rotation.x, -1.45, 0.25);
      if (b.rArm) b.rArm.rotation.x = THREE.MathUtils.lerp(b.rArm.rotation.x, -1.35, 0.25);
      if (b.rFore) b.rFore.rotation.x = THREE.MathUtils.lerp(b.rFore.rotation.x, -1.45, 0.25);
      if (b.head) b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, 0.12, 0.2);
    } else if (charObj.poseMode === 'peek') {
      // Left hand stays over eyes, right hand lowers slightly to peek!
      if (b.lArm) b.lArm.rotation.x = THREE.MathUtils.lerp(b.lArm.rotation.x, -1.35, 0.25);
      if (b.lFore) b.lFore.rotation.x = THREE.MathUtils.lerp(b.lFore.rotation.x, -1.45, 0.25);
      if (b.rArm) b.rArm.rotation.x = THREE.MathUtils.lerp(b.rArm.rotation.x, -0.55, 0.25);
      if (b.rFore) b.rFore.rotation.x = THREE.MathUtils.lerp(b.rFore.rotation.x, -0.75, 0.25);
      if (b.head) {
        b.head.rotation.y = THREE.MathUtils.lerp(b.head.rotation.y, 0.24, 0.2);
        b.head.rotation.z = THREE.MathUtils.lerp(b.head.rotation.z, -0.1, 0.2);
      }
    } else if (charObj.poseMode === 'curious') {
      if (b.head) {
        b.head.rotation.z = Math.sin(t * 3.5) * 0.12;
        b.head.rotation.x = 0.08;
      }
    } else if (charObj.poseMode === 'bump') {
      if (b.spine) b.spine.rotation.z = Math.sin(t * 16) * 0.12;
      if (b.head) b.head.rotation.z = -Math.sin(t * 16) * 0.18;
    } else if (charObj.poseMode === 'disappointed') {
      if (b.head) {
        b.head.rotation.y = Math.sin(t * 9) * 0.25;
        b.head.rotation.x = 0.22;
      }
    }
  }

  function createAffectionSprite() {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.font = '88px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💙', 64, 68);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0 });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.55, 0.55, 1);
    sp.position.set(0, 2.05, 0.2);
    return sp;
  }

  async function initScene() {
    if (initialized || loading || failed) return;
    const host = document.getElementById('login3dCanvasHost');
    if (!host) return;
    if (!window.THREE || !window.THREE.GLTFLoader) {
      failed = true;
      setStatusText('Max & Mia (3D unavailable — login form ready)');
      return;
    }

    loading = true;
    setStatusText('Loading Max & Mia...');

    try {
      const w = host.clientWidth || 340;
      const h = host.clientHeight || 220;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 50);
      camera.position.set(0, 1.25, 4.4);
      camera.lookAt(0, 0.95, 0);

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(w, h);
      renderer.outputEncoding = THREE.sRGBEncoding;
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const hemi = new THREE.HemisphereLight(0xe0f7ff, 0x0b1020, 1.15);
      scene.add(hemi);
      const dir = new THREE.DirectionalLight(0x00f2fe, 1.0);
      dir.position.set(2.5, 4, 3);
      scene.add(dir);
      const rim = new THREE.DirectionalLight(0xec4899, 0.65);
      rim.position.set(-2.5, 2.5, -2);
      scene.add(rim);

      clock = new THREE.Clock();
      affectionSprite = createAffectionSprite();
      scene.add(affectionSprite);

      const loader = new THREE.GLTFLoader();
      const loadGlb = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));

      const [manGltf, womanGltf] = await Promise.all([
        loadGlb('animations/mannequin-man.glb'),
        loadGlb('animations/mannequin-woman.glb')
      ]);

      maxChar = buildCharState(manGltf, 'Max', -2.4, -0.78, 0x00f2fe);
      miaChar = buildCharState(womanGltf, 'Mia', 2.4, 0.78, 0xec4899);
      scene.add(maxChar.root);
      scene.add(miaChar.root);

      initialized = true;
      loading = false;
      runEntranceSequence();
      if (active) startLoop();
    } catch (err) {
      loading = false;
      failed = true;
      setStatusText('Login form ready (3D fallback mode)');
    }
  }

  function clearSeqTimers() {
    clearTimeout(seqTimer);
    clearTimeout(peekTimer);
  }

  // Required sequence steps 1–5: Enter -> Notice -> Bump -> Funny React -> Collaborate to build login panel
  function runEntranceSequence() {
    if (!initialized) return;
    clearSeqTimers();
    const card = document.getElementById('loginFormCard');

    if (reducedMotion()) {
      maxChar.root.position.x = -0.75;
      miaChar.root.position.x = 0.75;
      maxChar.targetX = -0.75;
      miaChar.targetX = 0.75;
      maxChar.targetRotY = 0.2;
      miaChar.targetRotY = -0.2;
      playClip(maxChar, 'Idle');
      playClip(miaChar, 'Idle');
      if (card) card.style.opacity = '1';
      setStatusText('Max & Mia are ready!');
      return;
    }

    currentState = 'enter';
    if (card) {
      card.style.transition = 'transform 0.55s cubic-bezier(0.16,1,0.3,1), opacity 0.45s ease';
      card.style.opacity = '0.35';
      card.style.transform = 'scale(0.95) translateY(8px)';
    }

    // 1. Enter scene
    maxChar.poseMode = 'normal';
    miaChar.poseMode = 'normal';
    maxChar.targetX = -0.55;
    miaChar.targetX = 0.55;
    maxChar.targetRotY = 0.6;
    miaChar.targetRotY = -0.6;
    playClip(maxChar, 'Walk');
    playClip(miaChar, 'Walk');
    setStatusText('Max & Mia enter the scene...');

    // 2. Notice each other
    seqTimer = setTimeout(() => {
      if (!active) return;
      playClip(maxChar, 'Look Around');
      playClip(miaChar, 'Look Around');
      setStatusText('They notice each other!');

      // 3. Playfully bump into each other
      seqTimer = setTimeout(() => {
        if (!active) return;
        maxChar.targetX = -0.26;
        miaChar.targetX = 0.26;
        maxChar.poseMode = 'bump';
        miaChar.poseMode = 'bump';
        playClip(maxChar, 'Hit Reaction', true);
        playClip(miaChar, 'Hit Reaction', true);
        setStatusText('Oops! Playful bump!');

        // 4. Funny reaction
        seqTimer = setTimeout(() => {
          if (!active) return;
          maxChar.targetX = -0.82;
          miaChar.targetX = 0.82;
          maxChar.targetRotY = 0.25;
          miaChar.targetRotY = -0.25;
          maxChar.poseMode = 'normal';
          miaChar.poseMode = 'normal';
          playClip(maxChar, 'Shrug', true);
          playClip(miaChar, 'Wave', true);
          setStatusText('Max & Mia team up to build the login panel...');

          // 5. Collaborate to construct the login panel
          seqTimer = setTimeout(() => {
            if (!active) return;
            playClip(maxChar, 'Pointing');
            playClip(miaChar, 'Clapping');
            if (card) {
              card.style.opacity = '1';
              card.style.transform = 'scale(1) translateY(0)';
            }
            setStatusText('Panel built! Enter your admin credentials.');

            seqTimer = setTimeout(() => {
              if (!active) return;
              playClip(maxChar, 'Idle');
              playClip(miaChar, 'Idle');
            }, 900);
          }, 850);
        }, 700);
      }, 850);
    }, 900);
  }

  // 6. Max reacts to username input
  function onUsernameInput() {
    if (!initialized || currentState === 'success') return;
    currentState = 'username';
    maxChar.poseMode = 'curious';
    miaChar.poseMode = 'normal';
    playClip(maxChar, 'Thinking');
    playClip(miaChar, 'Idle');
    setStatusText('Max is checking your admin email...');
  }

  // 7, 8, 9. Mia reacts to password input, both cover eyes, Max peeks!
  function onPasswordFocus() {
    if (!initialized || currentState === 'success') return;
    currentState = 'password';
    maxChar.poseMode = 'coverEyes';
    miaChar.poseMode = 'coverEyes';
    playClip(maxChar, 'Idle');
    playClip(miaChar, 'Idle');
    setStatusText('Privacy mode: Max & Mia cover their eyes!');

    clearTimeout(peekTimer);
    isPeeking = false;
    peekTimer = setTimeout(() => {
      if (!active || currentState !== 'password') return;
      isPeeking = true;
      maxChar.poseMode = 'peek';
      setStatusText('Shh... Max is peeking through his fingers!');
    }, 1100);
  }

  function onPasswordBlur() {
    if (!initialized || currentState === 'success') return;
    clearTimeout(peekTimer);
    isPeeking = false;
    maxChar.poseMode = 'normal';
    miaChar.poseMode = 'normal';
    playClip(maxChar, 'Idle');
    playClip(miaChar, 'Idle');
  }

  // 10. Wrong login reaction
  function onLoginError() {
    if (!initialized) return;
    clearSeqTimers();
    currentState = 'error';
    maxChar.poseMode = 'disappointed';
    miaChar.poseMode = 'disappointed';
    playClip(maxChar, 'Hit Reaction', true);
    playClip(miaChar, 'Shrug', true);
    setStatusText('Uh oh! Wrong credentials — try again.');
    seqTimer = setTimeout(() => {
      if (!active) return;
      maxChar.poseMode = 'normal';
      miaChar.poseMode = 'normal';
      playClip(maxChar, 'Idle');
      playClip(miaChar, 'Idle');
    }, 1600);
  }

  // 11 & 12. Successful login celebration + optional short cartoon affection
  function onLoginSuccess() {
    if (!initialized) return;
    clearSeqTimers();
    currentState = 'success';
    maxChar.poseMode = 'normal';
    miaChar.poseMode = 'normal';
    maxChar.targetRotY = 0.15;
    miaChar.targetRotY = -0.15;
    playClip(maxChar, 'Cheering');
    playClip(miaChar, 'Clapping');
    setStatusText('Access granted! Max & Mia celebrate!');

    if (affectionEnabled && affectionSprite && !reducedMotion()) {
      affectionSprite.material.opacity = 1;
      affectionSprite.position.y = 1.9;
    }
  }

  function startLoop() {
    if (rafId) return;
    const tick = () => {
      if (!active || document.hidden) {
        rafId = null;
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      if (maxChar) {
        maxChar.root.position.x = THREE.MathUtils.lerp(maxChar.root.position.x, maxChar.targetX, 0.08);
        maxChar.root.rotation.y = THREE.MathUtils.lerp(maxChar.root.rotation.y, maxChar.targetRotY, 0.1);
        maxChar.mixer.update(dt);
        applyProceduralBones(maxChar, t);
      }
      if (miaChar) {
        miaChar.root.position.x = THREE.MathUtils.lerp(miaChar.root.position.x, miaChar.targetX, 0.08);
        miaChar.root.rotation.y = THREE.MathUtils.lerp(miaChar.root.rotation.y, miaChar.targetRotY, 0.1);
        miaChar.mixer.update(dt);
        applyProceduralBones(miaChar, t);
      }
      if (affectionSprite && affectionSprite.material.opacity > 0) {
        affectionSprite.position.y += dt * 0.45;
        affectionSprite.material.opacity = Math.max(0, affectionSprite.material.opacity - dt * 0.45);
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function onModalOpen() {
    active = true;
    if (!initialized && !loading && !failed) {
      initScene();
    } else if (initialized) {
      runEntranceSequence();
      startLoop();
    }
  }

  function onModalClose() {
    active = false;
    clearSeqTimers();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function resize() {
    const host = document.getElementById('login3dCanvasHost');
    if (!host || !renderer || !camera) return;
    const w = host.clientWidth || 340;
    const h = host.clientHeight || 220;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && active && initialized) {
      clock?.getDelta();
      startLoop();
    }
  });

  return {
    onModalOpen,
    onModalClose,
    onUsernameInput,
    onPasswordFocus,
    onPasswordBlur,
    onLoginError,
    onLoginSuccess
  };
})();
