import * as THREE from "three";
import { Viewer } from "./viewer";
import { loadAnatomyModel } from "./loaders";

// --------------------------------------------------
// INIT
// --------------------------------------------------
const container = document.getElementById("app")!;
const viewer = new Viewer(container);

// Lighting
viewer.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.3));
viewer.scene.add(new THREE.DirectionalLight(0xffffff, 1));

// Camera baseline
viewer.camera.position.set(0, 1.5, 5);
viewer.camera.lookAt(0, 0, 0);

// --------------------------------------------------
// LOAD ANATOMY MODEL
// --------------------------------------------------
let anatomyRoot: THREE.Object3D | null = null;

loadAnatomyModel("/assets/men.glb").then((model) => {
  anatomyRoot = model;

  // Normalize scale
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const targetHeight = 1.8;
  const scale = targetHeight / size.y;

  model.scale.setScalar(scale);
  model.position.sub(center.multiplyScalar(scale));

  // Ensure correct raycasting
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => (m.side = THREE.DoubleSide));
      } else {
        mesh.material.side = THREE.DoubleSide;
      }
    }
  });

  viewer.scene.add(model);

  viewer.controls.target.set(0, targetHeight / 2, 0);
  viewer.camera.position.set(0, targetHeight / 2, targetHeight * 2);
  viewer.camera.lookAt(viewer.controls.target);
  viewer.controls.update();

  console.log("Anatomy model ready");
});

// --------------------------------------------------
// RAYCASTING
// --------------------------------------------------
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function getHit(e: MouseEvent): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
  if (!anatomyRoot) return null;

  const rect = viewer.renderer.domElement.getBoundingClientRect();

  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, viewer.camera);

  const hits = raycaster.intersectObjects(viewer.scene.children, true);
  if (hits.length === 0 || !hits[0].face) return null;

  const hit = hits[0];

  return {
    point: hit.point.clone(),
    normal: (hit.face as THREE.Face).normal.clone().transformDirection(hit.object.matrixWorld)
  };
}

// --------------------------------------------------
// CREATE CIRCLE MARKER
// --------------------------------------------------
function createCircleMarker(
  position: THREE.Vector3,
  normal: THREE.Vector3
) {
  const radius = 0.04;
  const segments = 32;

  const geometry = new THREE.CircleGeometry(radius, segments);
  const material = new THREE.MeshBasicMaterial({
    color: 0xff0000,
    depthTest: true,
    depthWrite: false
  });

  const circle = new THREE.Mesh(geometry, material);

  // Orient circle to surface normal
  const up = new THREE.Vector3(0, 0, 1);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(up, normal);
  circle.quaternion.copy(quaternion);

  // Offset slightly outward
  const offset = normal.clone().multiplyScalar(0.002);
  circle.position.copy(position.clone().add(offset));

  viewer.scene.add(circle);
}

// --------------------------------------------------
// CLICK TO ADD MARKER
// --------------------------------------------------
const canvas = viewer.renderer.domElement;

canvas.addEventListener("click", (e) => {
  const hit = getHit(e);
  if (!hit) return;

  createCircleMarker(hit.point, hit.normal);
});

// --------------------------------------------------
// RESIZE
// --------------------------------------------------
function resize() {
  viewer.resize(container.clientWidth, container.clientHeight);
}
window.addEventListener("resize", resize);
resize();

// --------------------------------------------------
// LOOP
// --------------------------------------------------
function animate() {
  requestAnimationFrame(animate);
  viewer.render();
}
animate();
