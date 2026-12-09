// --- O'YIN SOZLAMALARI VA HOLATI ---
let scene, camera, renderer;
let player = {
    hp: 100,
    maxHp: 100,
    ammo: 30,
    maxAmmo: 30,
    reloading: false,
    kills: 0,
    alive: true,
    velocity: new THREE.Vector3(),
    onGround: true,
    speed: 14,
    height: 2.2
};

let isPlaying = false;
let yaw = 0, pitch = 0;
const keys = {};
let enemies = [];
let bullets = [];
let obstacles = [];
let medkits = [];
let gunGroup, muzzleFlash;
let gunRecoil = 0;
let walkTime = 0;

// Zona (Blue Zone)
let zoneMesh;
let zoneRadius = 110;
const minZoneRadius = 12;

// Audio Synthesizer (Tashqi fayl shart emas)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playShootSound(isPlayer = true) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = isPlayer ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isPlayer ? 180 : 120, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, audioCtx.currentTime + 0.12);
    gain.gain.setValueAtTime(isPlayer ? 0.25 : 0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
}

function playReloadSound() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc.frequency.setValueAtTime(600, audioCtx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}

// --- 3D SAHNANI YARATISH ---
function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.FogExp2(0x87ceeb, 0.008);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
    camera.rotation.order = 'YXZ';

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.getElementById('game-container').appendChild(renderer.domElement);

    // Yorug'lik
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff5e4, 0.9);
    dirLight.position.set(60, 100, 40);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 10;
    dirLight.shadow.camera.far = 250;
    const d = 110;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    createEnvironment();
    createPlayerWeapon();
}

function createEnvironment() {
    // Yer (Erangel uslubidagi yashil maydon)
    const groundGeo = new THREE.PlaneGeometry(300, 300);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x4b6f38, roughness: 0.9 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Ko'k Zona devori (Blue Zone)
    const zoneGeo = new THREE.CylinderGeometry(1, 1, 40, 64, 1, true);
    const zoneMat = new THREE.MeshBasicMaterial({
        color: 0x0088ff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide
    });
    zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
    zoneMesh.position.y = 20;
    scene.add(zoneMesh);

    // To'siqlar: Uylar, Qutilar va Daraxtlar
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.8 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.7 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033 });
    const leavesMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27 });

    for (let i = 0; i < 45; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 85;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;

        const type = Math.random();
        if (type < 0.4) {
            // Yog'och quti (Cover)
            const w = 2.5 + Math.random() * 2;
            const h = 2 + Math.random() * 1.5;
            const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), boxMat);
            box.position.set(x, h / 2, z);
            box.castShadow = true;
            box.receiveShadow = true;
            scene.add(box);
            obstacles.push({ x, z, radius: w * 0.65 });
        } else if (type < 0.7) {
            // Beton bino/devor
            const w = 5 + Math.random() * 4;
            const h = 4.5;
            const d = 4 + Math.random() * 3;
            const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
            house.position.set(x, h / 2, z);
            house.castShadow = true;
            house.receiveShadow = true;
            scene.add(house);
            obstacles.push({ x, z, radius: Math.max(w, d) * 0.6 });
        } else {
            // Daraxt
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 4), trunkMat);
            trunk.position.set(x, 2, z);
            trunk.castShadow = true;
            scene.add(trunk);

            const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6, 8), leavesMat);
            leaves.position.set(x, 6, z);
            leaves.castShadow = true;
            scene.add(leaves);
            obstacles.push({ x, z, radius: 1.0 });
        }
    }
}

function createPlayerWeapon() {
    gunGroup = new THREE.Group();

    // Qurol tanasi (AKM uslubida)
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e3b1e, roughness: 0.7 });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.45), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.35);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.22), woodMat);
    handguard.position.set(0, 0.01, -0.22);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.09), bodyMat);
    mag.position.set(0, -0.12, -0.05);
    mag.rotation.x = 0.25;

    // O'q chaqnashi (Muzzle Flash)
    const flashGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0 });
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.02, -0.55);

    gunGroup.add(receiver, barrel, handguard, mag, muzzleFlash);
    gunGroup.position.set(0.28, -0.25, -0.45);
    camera.add(gunGroup);
    scene.add(camera);
}

// --- DUSHMAN BOTLAR VA TIBBIYOT QUTILARI ---
function spawnEnemies(count) {
    enemies.forEach(e => scene.remove(e.mesh));
    enemies = [];

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb02a2a });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50 }); // Kaska (Level 3 helmet uslubi)

    for (let i = 0; i < count; i++) {
        const group = new THREE.Group();

        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.5), bodyMat);
        torso.position.y = 1.1;
        torso.castShadow = true;

        const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), headMat);
        head.position.y = 2.05;
        head.castShadow = true;

        const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.8, 0.4), headMat);
        leftLeg.position.set(-0.25, 0.4, 0);
        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.8, 0.4), headMat);
        rightLeg.position.set(0.25, 0.4, 0);

        group.add(torso, head, leftLeg, rightLeg);

        const angle = Math.random() * Math.PI * 2;
        const dist = 25 + Math.random() * 70;
        group.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);

        scene.add(group);
        enemies.push({
            mesh: group,
            leftLeg,
            rightLeg,
            hp: 100,
            speed: 5 + Math.random() * 2.5,
            shootTimer: 1 + Math.random() * 2,
            walkPhase: Math.random() * 10
        });
    }
}

function spawnMedkits(count) {
    medkits.forEach(m => scene.remove(m));
    medkits = [];

    const medMat = new THREE.MeshStandardMaterial({ color: 0x00ff66, emissive: 0x004411 });
    for (let i = 0; i < count; i++) {
        const med = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.8), medMat);
        const angle = Math.random() * Math.PI * 2;
        const dist = 10 + Math.random() * 75;
        med.position.set(Math.cos(angle) * dist, 0.5, Math.sin(angle) * dist);
        scene.add(med);
        medkits.push(med);
    }
}

// --- O'YINNI BOSHLASH VA BOSHQARUV ---
function startGame() {
    player.hp = 100;
    player.ammo = 30;
    player.reloading = false;
    player.kills = 0;
    player.alive = true;
    zoneRadius = 110;

    camera.position.set(0, player.height, 0);
    yaw = 0;
    pitch = 0;

    bullets.forEach(b => scene.remove(b.mesh));
    bullets = [];

    spawnEnemies(15);
    spawnMedkits(10);
    updateHUD();

    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('end-screen').style.display = 'none';
    document.getElementById('hud').style.display = 'block';

    isPlaying = true;
    renderer.domElement.requestPointerLock();
}

function endGame(victory) {
    isPlaying = false;
    document.exitPointerLock();
    document.getElementById('hud').style.display = 'none';
    const endScreen = document.getElementById('end-screen');
    const endTitle = document.getElementById('end-title');
    const endStats = document.getElementById('end-stats');

    endScreen.style.display = 'flex';
    if (victory) {
        endTitle.textContent = "WINNER WINNER CHICKEN DINNER!";
        endTitle.className = "title chicken-dinner";
        endStats.textContent = `O'ldirilgan dushmanlar: ${player.kills} | O'rin: #1`;
    } else {
        endTitle.textContent = "SIZ MAG'LUB BO'LDINGIZ";
        endTitle.className = "title eliminated";
        endStats.textContent = `O'ldirilgan dushmanlar: ${player.kills} | O'rin: #${enemies.length + 1}`;
    }
}

function shoot() {
    if (!isPlaying || player.reloading) return;
    if (player.ammo <= 0) {
        reload();
        return;
    }

    player.ammo--;
    updateHUD();
    playShootSound(true);

    // Qurol tepishi va chaqnash animatsiyasi
    gunRecoil = 0.12;
    muzzleFlash.material.opacity = 1;
    setTimeout(() => { muzzleFlash.material.opacity = 0; }, 50);

    // O'q yaratish
    const bulletGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const bulletMesh = new THREE.Mesh(bulletGeo, bulletMat);

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    bulletMesh.position.copy(camera.position).addScaledVector(dir, 0.8);
    scene.add(bulletMesh);

    bullets.push({
        mesh: bulletMesh,
        velocity: dir.multiplyScalar(95),
        isPlayer: true,
        life: 1.5
    });
}

function reload() {
    if (player.reloading || player.ammo === player.maxAmmo) return;
    player.reloading = true;
    document.getElementById('ammo-count').textContent = "...";
    playReloadSound();

    setTimeout(() => {
        player.ammo = player.maxAmmo;
        player.reloading = false;
        updateHUD();
    }, 1200);
}

function showHitmarker() {
    const hm = document.getElementById('hitmarker');
    hm.style.opacity = 1;
    setTimeout(() => { hm.style.opacity = 0; }, 120);
}

function takeDamage(amount) {
    if (!player.alive) return;
    player.hp = Math.max(0, player.hp - amount);
    updateHUD();

    const flash = document.getElementById('damage-flash');
    flash.style.opacity = 1;
    setTimeout(() => { flash.style.opacity = 0; }, 150);

    if (player.hp <= 0) {
        player.alive = false;
        endGame(false);
    }
}

function updateHUD() {
    document.getElementById('alive-count').textContent = enemies.length + 1;
    document.getElementById('kill-count').textContent = player.kills;
    document.getElementById('zone-radius').textContent = Math.round(zoneRadius) + "m";
    if (!player.reloading) {
        document.getElementById('ammo-count').textContent = player.ammo;
    }
    const hpPct = (player.hp / player.maxHp) * 100;
    document.getElementById('hp-bar').style.width = hpPct + "%";
    document.getElementById('hp-text').textContent = Math.ceil(player.hp) + " HP";
}

// --- HODISALAR (EVENTS) ---
window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyR' && isPlaying) reload();
    if (e.code === 'Space' && isPlaying && player.onGround) {
        player.velocity.y = 8.5;
        player.onGround = false;
    }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

window.addEventListener('mousemove', (e) => {
    if (!isPlaying || document.pointerLockElement !== renderer.domElement) return;
    yaw -= e.movementX * 0.0022;
    pitch -= e.movementY * 0.0022;
    pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, pitch));
});

window.addEventListener('mousedown', (e) => {
    if (!isPlaying) return;
    if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock();
        return;
    }
    if (e.button === 0) shoot();
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);

// --- ASOSIY 3D ANIMATSIYA SIKLI ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);

    if (isPlaying) {
        // 1. Kamera aylanishi
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        // 2. O'yinchi harakati
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const moveDir = new THREE.Vector3();

        if (keys['KeyW']) moveDir.add(forward);
        if (keys['KeyS']) moveDir.sub(forward);
        if (keys['KeyD']) moveDir.add(right);
        if (keys['KeyA']) moveDir.sub(right);

        if (moveDir.lengthSq() > 0) {
            moveDir.normalize();
            camera.position.addScaledVector(moveDir, player.speed * dt);
            walkTime += dt * 10;
        }

        // To'siqlar bilan to'qnashuv
        obstacles.forEach(obs => {
            const dx = camera.position.x - obs.x;
            const dz = camera.position.z - obs.z;
            const dist = Math.hypot(dx, dz);
            const minDist = obs.radius + 0.7;
            if (dist < minDist && dist > 0) {
                camera.position.x = obs.x + (dx / dist) * minDist;
                camera.position.z = obs.z + (dz / dist) * minDist;
            }
        });

        // Gravitatsiya va sakrash
        player.velocity.y -= 22 * dt;
        camera.position.y += player.velocity.y * dt;
        if (camera.position.y <= player.height) {
            camera.position.y = player.height;
            player.velocity.y = 0;
            player.onGround = true;
        }

        // 3. Qurol animatsiyasi (yurish tebranishi va recoil)
        gunRecoil = THREE.MathUtils.lerp(gunRecoil, 0, dt * 15);
        const bobX = Math.cos(walkTime) * 0.012 * (moveDir.lengthSq() > 0 ? 1 : 0);
        const bobY = Math.abs(Math.sin(walkTime)) * 0.015 * (moveDir.lengthSq() > 0 ? 1 : 0);
        gunGroup.position.set(0.28 + bobX, -0.25 - bobY, -0.45 + gunRecoil);
        gunGroup.rotation.x = player.reloading ? -0.6 : gunRecoil * 1.5;

        // 4. Ko'k Zona qisqarishi va zarari
        if (zoneRadius > minZoneRadius) {
            zoneRadius -= dt * 1.4;
        }
        zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
        document.getElementById('zone-radius').textContent = Math.round(zoneRadius) + "m";

        const playerDistFromCenter = Math.hypot(camera.position.x, camera.position.z);
        const zoneWarning = document.getElementById('zone-warning');
        if (playerDistFromCenter > zoneRadius) {
            zoneWarning.style.display = 'block';
            takeDamage(8 * dt);
        } else {
            zoneWarning.style.display = 'none';
        }

        // 5. Tibbiyot qutilari (Medkits) animatsiyasi va olish
        for (let i = medkits.length - 1; i >= 0; i--) {
            const med = medkits[i];
            med.rotation.y += dt * 2;
            if (camera.position.distanceTo(med.position) < 2.2 && player.hp < 100) {
                player.hp = Math.min(100, player.hp + 40);
                updateHUD();
                scene.remove(med);
                medkits.splice(i, 1);
            }
        }

        // 6. Dushman botlar AI va 3D yurish animatsiyasi
        for (let i = enemies.length - 1; i >= 0; i--) {
            const enemy = enemies[i];
            const ePos = enemy.mesh.position;
            const toPlayer = new THREE.Vector3().subVectors(camera.position, ePos);
            toPlayer.y = 0;
            const dist = toPlayer.length();

            // Dushman o'yinchiga qaraydi
            enemy.mesh.lookAt(camera.position.x, 0, camera.position.z);

            // Harakatlanish va oyoq animatsiyasi
            if (dist > 12) {
                toPlayer.normalize();
                ePos.addScaledVector(toPlayer, enemy.speed * dt);
                enemy.walkPhase += dt * 10;
                enemy.leftLeg.rotation.x = Math.sin(enemy.walkPhase) * 0.6;
                enemy.rightLeg.rotation.x = -Math.sin(enemy.walkPhase) * 0.6;
            } else {
                enemy.leftLeg.rotation.x = 0;
                enemy.rightLeg.rotation.x = 0;
            }

            // Dushman o'q uzishi
            enemy.shootTimer -= dt;
            if (enemy.shootTimer <= 0 && dist < 55) {
                enemy.shootTimer = 1.4 + Math.random() * 1.5;
                playShootSound(false);

                const bMesh = new THREE.Mesh(
                    new THREE.SphereGeometry(0.1, 6, 6),
                    new THREE.MeshBasicMaterial({ color: 0xff3333 })
                );
                bMesh.position.set(ePos.x, 1.5, ePos.z);
                const aimDir = new THREE.Vector3().subVectors(camera.position, bMesh.position).normalize();
                // Biroz noaniqlik qo'shamiz
                aimDir.x += (Math.random() - 0.5) * 0.12;
                aimDir.y += (Math.random() - 0.5) * 0.08;
                aimDir.z += (Math.random() - 0.5) * 0.12;

                scene.add(bMesh);
                bullets.push({
                    mesh: bMesh,
                    velocity: aimDir.multiplyScalar(45),
                    isPlayer: false,
                    life: 2.0
                });
            }
        }

        // 7. O'qlar harakati va to'qnashuvlar
        for (let i = bullets.length - 1; i >= 0; i--) {
            const b = bullets[i];
            b.mesh.position.addScaledVector(b.velocity, dt);
            b.life -= dt;

            let hit = false;

            if (b.isPlayer) {
                // Dushmanga tegishini tekshirish
                for (let j = enemies.length - 1; j >= 0; j--) {
                    const enemy = enemies[j];
                    const dx = b.mesh.position.x - enemy.mesh.position.x;
                    const dz = b.mesh.position.z - enemy.mesh.position.z;
                    const dy = b.mesh.position.y - 1.2;

                    if (Math.hypot(dx, dz) < 0.8 && Math.abs(dy) < 1.2) {
                        enemy.hp -= 35;
                        showHitmarker();
                        hit = true;

                        if (enemy.hp <= 0) {
                            scene.remove(enemy.mesh);
                            enemies.splice(j, 1);
                            player.kills++;
                            updateHUD();
                            if (enemies.length === 0) {
                                endGame(true);
                            }
                        }
                        break;
                    }
                }
            } else {
                // O'yinchiga tegishini tekshirish
                if (b.mesh.position.distanceTo(camera.position) < 0.9) {
                    takeDamage(12);
                    hit = true;
                }
            }

            if (hit || b.life <= 0 || b.mesh.position.y < 0) {
                scene.remove(b.mesh);
                bullets.splice(i, 1);
            }
        }
    }

    renderer.render(scene, camera);
}

initScene();
animate();
