// player-controller.js - Logique de déplacement, collisions et contrôleur
import * as THREE from 'three';

// Constante de vitesse de déplacement
export const MOVE_SPEED = 3.75;

// État du joystick / déplacement
export const moveData = { active: false, angle: 0, distance: 0 };

// --- Contrôle clavier (flèches directionnelles + ZQSD/WASD) ---
const keys = { up: false, down: false, left: false, right: false };

function setKey(code, pressed) {
    switch (code) {
        case 'ArrowUp': case 'KeyW': case 'KeyZ':    keys.up = pressed; break;
        case 'ArrowDown': case 'KeyS':                keys.down = pressed; break;
        case 'ArrowLeft': case 'KeyA': case 'KeyQ':   keys.left = pressed; break;
        case 'ArrowRight': case 'KeyD':               keys.right = pressed; break;
        default: return false;
    }
    return true;
}

function initKeyboard() {
    window.addEventListener('keydown', (e) => {
        if (setKey(e.code, true)) {
            e.preventDefault();
        }
    });
    window.addEventListener('keyup', (e) => {
        if (setKey(e.code, false)) {
            e.preventDefault();
        }
    });
    // Si la fenêtre perd le focus, on relâche toutes les touches
    window.addEventListener('blur', () => {
        keys.up = keys.down = keys.left = keys.right = false;
    });
}

// Traduit l'état des touches en moveData (angle/distance cohérents avec le joystick)
function updateKeyboardMoveData() {
    // Vecteur directionnel : x = droite/gauche, y = haut/bas
    let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let dy = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);

    if (dx === 0 && dy === 0) return false;

    // Normaliser pour éviter d'aller plus vite en diagonale
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;

    // Reproduit le repère du joystick nipplejs :
    // angle 0 = vers le haut (avancer), sens horaire. distance ∈ [0,1].
    moveData.active = true;
    moveData.distance = 1.0;
    // atan2(dx, dy) => 0 en haut, PI/2 à droite, etc.
    moveData.angle = Math.atan2(dx, dy);
    return true;
}

export function initControls() {
    initKeyboard();
    initJoystick();
}

export function initJoystick() {
    manager = nipplejs.create({
        zone: document.getElementById('joystick-zone'),
        mode: 'static',
        position: { left: '50%', top: '50%' },
        color: 'white',
        size: 100
    });

    manager.on('move', (evt, data) => {
        // Le joystick tactile a la priorité tant qu'il est actif
        moveData.active = true;
        moveData.angle = data.angle.radian;
        moveData.distance = data.distance / 50;
        joystickActive = true;
    });

    manager.on('end', () => {
        joystickActive = false;
        moveData.active = false;
    });
}

let manager = null;
let joystickActive = false;

// Raycaster "en dur" pour éviter d'en allouer pour chaque frame
const collisionRaycaster = new THREE.Raycaster();
const moveDir = new THREE.Vector3();
const upAxis = new THREE.Vector3(0, 1, 0);

// --- État de la physique (Gravité / Sauts) ---
let velocityY = 0;
const GRAVITY = -18.0;
const TERMINAL_VELOCITY = -30.0;

export function updateMovement(delta, model, mixer, camera, controls, walkAction, idleAction, colliders, onUpdate) {
    if (!model || !mixer) return;

    // Mise à jour du clavier (sauf si le joystick tactile est actif)
    if (!joystickActive) {
        const kb = updateKeyboardMoveData();
        if (!kb) {
            moveData.active = false;
        }
    }

    // --- 1. Gravité / Altitude (Axe Y) ---
    let onGround = false;
    if (colliders && colliders.length > 0) {
        const originDown = model.position.clone();
        originDown.y += 0.63;
        const downDir = new THREE.Vector3(0, -1, 0);
        collisionRaycaster.set(originDown, downDir);
        const groundIntersects = collisionRaycaster.intersectObjects(colliders, true);
        if (groundIntersects.length > 0 && groundIntersects[0].distance <= 0.68) {
            onGround = true;
            model.position.y = groundIntersects[0].point.y;
            velocityY = 0;
        } else {
            onGround = false;
        }
    }

    if (!onGround) {
        velocityY += GRAVITY * delta;
        if (velocityY < TERMINAL_VELOCITY) velocityY = TERMINAL_VELOCITY;
        model.position.y += velocityY * delta;
    }

    if (moveData.active) {
        // Orienter le personnage selon la caméra + direction
        const angleCamera = Math.atan2(
            camera.position.x - model.position.x,
            camera.position.z - model.position.z
        );

        model.rotation.y = angleCamera + moveData.angle - Math.PI / 2;

        const speed = MOVE_SPEED * delta * moveData.distance;

        // --- Collisions ---
        let canMove = true;
        if (colliders && colliders.length > 0) {
            moveDir.set(0, 0, -1).applyAxisAngle(upAxis, model.rotation.y).normalize();
            const origin = model.position.clone().add(new THREE.Vector3(0, 0.42, 0));
            collisionRaycaster.set(origin, moveDir);
            const intersects = collisionRaycaster.intersectObjects(colliders, true);
            if (intersects.length > 0 && intersects[0].distance < speed + 0.25) {
                const normalY = intersects[0].face ? intersects[0].face.normal.y : 0;
                if (normalY < 0.4) {
                    canMove = false;
                }
            }
        }

        if (canMove) {
            model.translateZ(-speed);
        }

        walkAction.setEffectiveWeight(canMove ? 1 : 0);
        idleAction.setEffectiveWeight(canMove ? 0 : 1);
        walkAction.timeScale = moveData.distance * 1.05;

        controls.target.copy(model.position).add(new THREE.Vector3(0, 0.42, 0));
    } else {
        walkAction.setEffectiveWeight(0);
        idleAction.setEffectiveWeight(1);
        controls.target.copy(model.position).add(new THREE.Vector3(0, 0.42, 0));
    }

    if (onUpdate) {
        onUpdate(
            model.position,
            model.rotation.y,
            moveData.active ? 'walk' : 'idle'
        );
    }
}
