// Setup Three.js scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('container').appendChild(renderer.domElement);

camera.position.z = 50;

// Arrays to hold shapes and particles
let shapes = [];
let backgroundShapes = []; // New array for background shapes
let particleSystems = [];
const numShapes = 50; // Number of geometric shapes
const numBackgroundShapes = 20; // Number of background shapes
let trails = []; // Array for trails
let bgTrails = []; // Trails for background shapes
let plexusLines = []; // For plexus effect

// Function to create a random geometry
function randomGeometry() {
    const types = [
        new THREE.BoxGeometry(1, 1, 1), // Cube
        new THREE.SphereGeometry(1, 32, 32), // Sphere
        new THREE.ConeGeometry(1, 2, 32), // Cone
        new THREE.CylinderGeometry(0.5, 0.5, 2, 32), // Cylinder
        new THREE.IcosahedronGeometry(1, 1) // Approx metaball-like
    ];
    return types[Math.floor(Math.random() * types.length)];
}

// Modified createShape to use random geometry and add velocity
function createShape(isBackground = false) {
    const geometry = randomGeometry();
    const material = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0.0 },
            color: { value: new THREE.Color(Math.random() * 0xffffff) },
            pulseSpeed: { value: 1.0 },
            brightness: { value: 1.0 }
        },
        vertexShader: `
            uniform float time;
            uniform float pulseSpeed;
            varying vec2 vUv;
            void main() {
                vUv = uv;
                vec3 pos = position;
                float scale = 1.0 + 0.2 * sin(time * pulseSpeed);
                pos *= scale;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 color;
            uniform float brightness;
            varying vec2 vUv;
            void main() {
                gl_FragColor = vec4(color * brightness, 1.0);
            }
        `,
        wireframe: true // For cosmic, wireframe look
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set((Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100 - 50); // Background deeper
    mesh.userData.velocity = new THREE.Vector3(0, 0, 0); // For smooth movements
    mesh.userData.scaleTarget = 1; // For smooth scaling
    mesh.userData.brightnessTarget = 1.0; // For smooth brightness
    scene.add(mesh);
    return mesh;
}

// Create shapes and trails
for (let i = 0; i < numShapes; i++) {
    const shape = createShape();
    shapes.push(shape);

    // Create trail
    const trailGeometry = new THREE.BufferGeometry();
    const trailMaterial = new THREE.LineBasicMaterial({ color: shape.material.uniforms.color.value, transparent: true, opacity: 0.3 });
    const trail = new THREE.Line(trailGeometry, trailMaterial);
    trail.userData.positions = [];
    scene.add(trail);
    trails.push(trail);
}

// Create background shapes and trails
for (let i = 0; i < numBackgroundShapes; i++) {
    const bgShape = createShape(true);
    backgroundShapes.push(bgShape);

    // Create trail
    const trailGeometry = new THREE.BufferGeometry();
    const trailMaterial = new THREE.LineBasicMaterial({ color: bgShape.material.uniforms.color.value, transparent: true, opacity: 0.1 }); // Lighter trail
    const trail = new THREE.Line(trailGeometry, trailMaterial);
    trail.userData.positions = [];
    scene.add(trail);
    bgTrails.push(trail);
}

// Function to update trails
function updateTrails() {
    shapes.forEach((shape, index) => {
        const trail = trails[index];
        trail.userData.positions.push(shape.position.clone());
        if (trail.userData.positions.length > 50) { // Limit trail length
            trail.userData.positions.shift();
        }
        const positions = new Float32Array(trail.userData.positions.length * 3);
        trail.userData.positions.forEach((pos, i) => {
            positions[i * 3] = pos.x;
            positions[i * 3 + 1] = pos.y;
            positions[i * 3 + 2] = pos.z;
        });
        trail.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trail.geometry.setDrawRange(0, trail.userData.positions.length);
    });
}

// Modified createParticles with target option for inter-shape travel
function createParticles(source, target = null) {
    const particleCount = 100;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = source.position.x;
        positions[i * 3 + 1] = source.position.y;
        positions[i * 3 + 2] = source.position.z;
        if (target) {
            const dir = target.position.clone().sub(source.position).normalize();
            velocities[i * 3] = dir.x * 0.05 + (Math.random() - 0.5) * 0.01;
            velocities[i * 3 + 1] = dir.y * 0.05 + (Math.random() - 0.5) * 0.01;
            velocities[i * 3 + 2] = dir.z * 0.05 + (Math.random() - 0.5) * 0.01;
        } else {
            velocities[i * 3] = (Math.random() - 0.5) * 0.1;
            velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.1;
            velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
        }
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
        size: 0.1,
        color: 0xffffff,
        transparent: true,
        opacity: 1.0 // Start fully opaque
    });

    const particles = new THREE.Points(geometry, material);
    particles.userData = { velocities, life: 0, maxLife: 200 }; // Life for particles
    scene.add(particles);
    return particles;
}

// Function to update plexus lines
function updatePlexus() {
    // Remove old lines
    plexusLines.forEach(line => scene.remove(line));
    plexusLines = [];

    // Connect nearby shapes
    for (let i = 0; i < shapes.length; i++) {
        for (let j = i + 1; j < shapes.length; j++) {
            const dist = shapes[i].position.distanceTo(shapes[j].position);
            if (dist < 20) { // Threshold for connection
                const geometry = new THREE.BufferGeometry().setFromPoints([shapes[i].position, shapes[j].position]);
                const material = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 });
                const line = new THREE.Line(geometry, material);
                scene.add(line);
                plexusLines.push(line);
            }
        }
    }
}

// Animation loop
let time = 0;
function animate() {
    requestAnimationFrame(animate);
    time += 0.01;

    // Resting state movement for main shapes
    shapes.forEach(shape => {
        shape.userData.velocity.multiplyScalar(0.98); // Damping
        shape.position.add(shape.userData.velocity);
        shape.position.x += Math.sin(time + shape.position.y) * 0.01;
        shape.position.y += Math.cos(time + shape.position.z) * 0.01;
        shape.position.z += Math.sin(time + shape.position.x) * 0.01;

        // Smooth scale
        shape.scale.setScalar(THREE.MathUtils.lerp(shape.scale.x, shape.userData.scaleTarget, 0.05));

        // Smooth brightness
        shape.material.uniforms.brightness.value = THREE.MathUtils.lerp(
            shape.material.uniforms.brightness.value,
            shape.userData.brightnessTarget,
            0.05
        );
    });

    // Movement for background shapes
    backgroundShapes.forEach(shape => {
        shape.position.x += Math.sin(time + shape.position.z) * 0.005;
        shape.position.y += Math.cos(time + shape.position.x) * 0.005;
        shape.position.z += Math.sin(time + shape.position.y) * 0.005;
    });

    // Pulsate all shapes (main and background)
    [...shapes, ...backgroundShapes].forEach(shape => {
        shape.material.uniforms.time.value = time;
    });

    // Update particles with fade out
    particleSystems = particleSystems.filter(ps => {
        if (ps.userData.life < ps.userData.maxLife) {
            const positions = ps.geometry.attributes.position.array;
            for (let i = 0; i < positions.length; i += 3) {
                positions[i] += ps.userData.velocities[i];
                positions[i + 1] += ps.userData.velocities[i + 1];
                positions[i + 2] += ps.userData.velocities[i + 2];
            }
            ps.geometry.attributes.position.needsUpdate = true;
            ps.userData.life++;
            // Fade out
            ps.material.opacity = 1.0 - (ps.userData.life / ps.userData.maxLife);
            return true;
        } else {
            scene.remove(ps);
            return false;
        }
    });

    // Periodic particle emission for main
    if (Math.random() < 0.01) {
        const randomShape = shapes[Math.floor(Math.random() * shapes.length)];
        particleSystems.push(createParticles(randomShape));
    }

    // Periodic particle emission for background (less frequent)
    if (Math.random() < 0.005) {
        const randomBg = backgroundShapes[Math.floor(Math.random() * backgroundShapes.length)];
        particleSystems.push(createParticles(randomBg));
    }

    // Inter-shape particle emission
    if (Math.random() < 0.005) {
        const sourceIdx = Math.floor(Math.random() * shapes.length);
        let targetIdx = Math.floor(Math.random() * shapes.length);
        while (targetIdx === sourceIdx) targetIdx = Math.floor(Math.random() * shapes.length);
        particleSystems.push(createParticles(shapes[sourceIdx], shapes[targetIdx]));
    }

    // Update trails for main and background
    updateTrails();
    updateBgTrails(); // Add this function similar to updateTrails but for bgTrails

    // Update plexus
    updatePlexus();

    renderer.render(scene, camera);
}
animate();

// Add updateBgTrails function similar to updateTrails
function updateBgTrails() {
    backgroundShapes.forEach((shape, index) => {
        const trail = bgTrails[index];
        trail.userData.positions.push(shape.position.clone());
        if (trail.userData.positions.length > 30) { // Shorter trail
            trail.userData.positions.shift();
        }
        const positions = new Float32Array(trail.userData.positions.length * 3);
        trail.userData.positions.forEach((pos, i) => {
            positions[i * 3] = pos.x;
            positions[i * 3 + 1] = pos.y;
            positions[i * 3 + 2] = pos.z;
        });
        trail.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trail.geometry.setDrawRange(0, trail.userData.positions.length);
    });
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Button functionalities
document.getElementById('btn1').addEventListener('click', () => {
    // Button 1: Smooth oscillation, give impulse via velocity
    shapes.forEach(shape => {
        shape.material.uniforms.pulseSpeed.value = 2.0;
        shape.userData.velocity.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5));
    });
    setTimeout(() => {
        shapes.forEach(shape => shape.material.uniforms.pulseSpeed.value = 1.0);
    }, 2000);
});

document.getElementById('btn2').addEventListener('click', () => {
    // Button 2: Sharply increase size x2, emit particles, smooth return
    shapes.forEach(shape => {
        shape.userData.scaleTarget = 2;
        particleSystems.push(createParticles(shape)); // Emit particles
        setTimeout(() => {
            shape.userData.scaleTarget = 1;
        }, 1000); // Start returning after 1 second
    });
});

document.getElementById('btn3').addEventListener('click', () => {
    // Button 3: Change color and increase brightness with smooth fade
    shapes.forEach(shape => {
        shape.material.uniforms.color.value.setHex(Math.random() * 0xffffff);
        shape.userData.brightnessTarget = 1.5;
        setTimeout(() => {
            shape.userData.brightnessTarget = 1.0;
        }, 2000); // Start fading after 2 seconds
    });
});

document.getElementById('btn4').addEventListener('click', () => {
    // Button 4: Impulse from center to edges via velocity
    shapes.forEach(shape => {
        const direction = shape.position.clone().normalize();
        shape.userData.velocity.add(direction.multiplyScalar(0.5)); // Smoother impulse
    });
});

document.getElementById('btn5').addEventListener('click', () => {
    // Button 5: Randomly change shapes
    shapes.forEach(shape => {
        shape.position.set((Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100);
        shape.material.uniforms.color.value.setHex(Math.random() * 0xffffff);
        shape.material.uniforms.pulseSpeed.value = Math.random() * 2 + 0.5;
    });
});
