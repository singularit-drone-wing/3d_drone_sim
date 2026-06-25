import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './styles.css';

const app = document.querySelector('#app');

app.innerHTML = `
  <main class="shell">
    <section class="stage" aria-label="Drone viewer">
      <canvas class="viewer" data-viewer></canvas>
      <button class="labels-toggle" type="button" aria-pressed="true" data-label-toggle>
        Hide labels
      </button>
      <svg class="label-ink" data-label-ink aria-hidden="true"></svg>
      <div class="labels" data-labels></div>
    </section>
  </main>
`;

const canvas = document.querySelector('[data-viewer]');
const labelToggle = document.querySelector('[data-label-toggle]');
const labelsLayer = document.querySelector('[data-labels]');
const labelInk = document.querySelector('[data-label-ink]');
let labelsVisible = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f2f4);

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 500);
camera.position.set(0, 6, 28);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setClearColor(0xf0f2f4, 1);

const hemi = new THREE.HemisphereLight(0xffffff, 0xaab3bd, 1.65);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 3.8);
keyLight.position.set(10, 18, 14);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xf3f5f7, 0.7);
fillLight.position.set(-14, 8, 10);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xc0c7d0, 1.25);
rimLight.position.set(-10, 6, -14);
scene.add(rimLight);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.45;
controls.minDistance = 12;
controls.maxDistance = 55;
controls.enablePan = false;

const anchorDefs = [
  {
    id: 'motors',
    title: 'Motors',
    detail: 'Brushless lift units',
    nodes: ['motor_top1', 'motor_top2', 'motor_top3', 'motor_top4'],
    offset: { x: 210, y: -128 },
  },
  {
    id: 'landing-gear',
    title: 'Landing Gear',
    detail: 'Shock-friendly supports',
    nodes: ['leg_lf_main1', 'leg_rt_main1'],
    offset: { x: -220, y: 120 },
  },
  {
    id: 'camera',
    title: 'Camera',
    detail: 'Forward-facing camera plate',
    nodes: ['camera_plate_top1', 'camera_plate_btm1', 'polySurface44'],
    offset: { x: 180, y: 104 },
  },
  {
    id: 'dampner-pad',
    title: 'Dampner Pad',
    detail: 'Vibration isolation pad',
    nodes: ['leg_lf_pad_a1', 'leg_rt_pad_a1'],
    offset: { x: -230, y: -76 },
  },
  {
    id: 'flight-controller',
    title: 'Flight Controller',
    detail: 'Core stabilizing board',
    nodes: ['Dronr_body7', 'Dronr_body8', 'Dronr_body9'],
    offset: { x: 16, y: -22 },
  },
];

const labelState = anchorDefs.map((definition) => {
  const element = document.createElement('article');
  element.className = 'callout';
  element.innerHTML = `
    <span class="callout__dot"></span>
    <div class="callout__text">
      <strong>${definition.title}</strong>
      <span>${definition.detail}</span>
    </div>
  `;
  labelsLayer.appendChild(element);

  return {
    ...definition,
    element,
    target: new THREE.Vector3(),
    visible: false,
  };
});

const ambientPlane = new THREE.Mesh(
  new THREE.CircleGeometry(18, 80),
  new THREE.MeshBasicMaterial({ color: 0xd8dce1, transparent: true, opacity: 0.24 })
);
ambientPlane.rotation.x = -Math.PI / 2;
ambientPlane.position.y = -28;
scene.add(ambientPlane);

const loader = new GLTFLoader();
const modelGroup = new THREE.Group();
scene.add(modelGroup);

const tempBox = new THREE.Box3();
const tempCenter = new THREE.Vector3();
const tempSize = new THREE.Vector3();
const tempWorld = new THREE.Vector3();

function syncLabelVisibility() {
  labelToggle.setAttribute('aria-pressed', String(labelsVisible));
  labelToggle.textContent = labelsVisible ? 'Hide labels' : 'Show labels';
  labelsLayer.hidden = !labelsVisible;
  labelInk.hidden = !labelsVisible;
}

labelToggle.addEventListener('click', () => {
  labelsVisible = !labelsVisible;
  syncLabelVisibility();
  updateLabels();
});

syncLabelVisibility();

function getAnchoredTarget(root, names) {
  const box = new THREE.Box3();
  let found = false;

  names.forEach((name) => {
    const object = root.getObjectByName(name);
    if (!object) {
      return;
    }

    object.updateWorldMatrix(true, false);
    tempBox.setFromObject(object);
    if (!tempBox.isEmpty()) {
      if (!found) {
        box.copy(tempBox);
        found = true;
      } else {
        box.union(tempBox);
      }
    }
  });

  if (!found) {
    return null;
  }

  return box.getCenter(new THREE.Vector3());
}

function fitCameraToModel(bounds) {
  bounds.getCenter(tempCenter);
  bounds.getSize(tempSize);

  const maxDimension = Math.max(tempSize.x, tempSize.y, tempSize.z);
  const distance = maxDimension / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
  const framedDistance = distance * 1.65;

  camera.near = Math.max(0.1, framedDistance / 100);
  camera.far = framedDistance * 100;
  camera.updateProjectionMatrix();

  camera.position.set(tempCenter.x + framedDistance * 0.05, tempCenter.y + framedDistance * 0.1, tempCenter.z + framedDistance);
  controls.target.copy(tempCenter);
  controls.update();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  labelInk.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

loader.setPath('/model/');
loader.load(
  'scene.gltf',
  (gltf) => {
    const model = gltf.scene;
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = true;
      }
    });

    tempBox.setFromObject(model);
    tempBox.getCenter(tempCenter);
    model.position.sub(tempCenter);
    modelGroup.add(model);

    const framedBox = new THREE.Box3().setFromObject(modelGroup);
    fitCameraToModel(framedBox);
    updateLabels();
  },
  undefined,
  () => {
    app.insertAdjacentHTML('beforeend', '<div class="status status--error">The drone model could not be loaded.</div>');
  }
);

function updateLabels() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isCompact = width < 760;

  const root = modelGroup.children[0];
  if (!root) {
    labelInk.innerHTML = '';
    return;
  }

  const lines = [];

  labelState.forEach((definition) => {
    const target = getAnchoredTarget(root, definition.nodes);
    if (!target) {
      definition.element.classList.remove('is-visible');
      definition.visible = false;
      return;
    }

    tempWorld.copy(target).project(camera);
    const projectedX = (tempWorld.x * 0.5 + 0.5) * width;
    const projectedY = (-tempWorld.y * 0.5 + 0.5) * height;
    const mobileScale = isCompact ? 0.62 : 1;
    const offsetX = definition.offset.x * mobileScale;
    const offsetY = definition.offset.y * mobileScale;
    const x = THREE.MathUtils.clamp(projectedX + offsetX, 100, width - 100);
    const y = THREE.MathUtils.clamp(projectedY + offsetY, 88, height - 88);

    definition.element.style.left = `${x}px`;
    definition.element.style.top = `${y}px`;
    definition.element.classList.toggle('is-visible', labelsVisible);
    definition.visible = tempWorld.z > -1 && tempWorld.z < 1;

    if (labelsVisible && definition.visible) {
      const dx = x - projectedX;
      const dy = y - projectedY;
      const distance = Math.max(Math.hypot(dx, dy), 1);
      const inset = 28;
      const targetX = x - (dx / distance) * inset;
      const targetY = y - (dy / distance) * inset;

      lines.push(`
        <line
          x1="${projectedX.toFixed(2)}"
          y1="${projectedY.toFixed(2)}"
          x2="${targetX.toFixed(2)}"
          y2="${targetY.toFixed(2)}"
          class="label-line is-visible"
          marker-end="url(#arrow-tip)"
        />
      `);
    }
  });

  labelInk.innerHTML = labelsVisible ? `
    <defs>
      <marker id="arrow-tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z"></path>
      </marker>
    </defs>
    ${lines.join('')}
  ` : '';
}

function animate() {
  controls.update();
  renderer.render(scene, camera);
  updateLabels();
}

resize();
window.addEventListener('resize', resize);
renderer.setAnimationLoop(animate);