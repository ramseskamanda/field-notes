// The 3D part of <LayoutViewer>: one .glb from sim/export_layouts.py (a node per layer, 1 unit to the µm, y up), three.js,
// and a camera. It draws only when something changes. The component loads this file, and three.js with it, when a reader
// opens the viewer.
import { BoxGeometry, Box3, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface Group {
	id: string;
	layers: string[];
}
export interface Pose {
	turn: number; // degrees round, from the front
	up: number; // degrees above the horizon
	at: [number, number, number]; // what the camera looks at, µm
	width: number; // µm seen across the frame
}
export interface Viewer {
	show(id: string, on: boolean): void;
	apart(t: number): void; // 0: as made; 1: LIFT µm between neighbouring groups
	pose(p: Partial<Pose>, glide?: boolean): void;
	turn(dTurn: number, dUp: number): void;
	zoom(f: number): void;
	name(x: number, y: number): string | null; // the layer under a point of the canvas, each way from 0 to 1
	current(): Pose;
}

const LIFT = 7;
const FOV = 24;

export async function open(canvas: HTMLCanvasElement, url: string, groups: Group[], start: Pose): Promise<Viewer> {
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	const gltf = await new GLTFLoader().loadAsync(url);
	const scene = new Scene();
	scene.add(new HemisphereLight(0xffffff, 0x9aa3b5, 2.1));
	const sun = new DirectionalLight(0xffffff, 2.2);
	sun.position.set(-40, 90, 60);
	scene.add(sun);
	const fill = new DirectionalLight(0xffffff, 0.7);
	fill.position.set(70, 30, -50);
	scene.add(fill);

	// the model: its root holds one node per layer
	const root = gltf.scene.children[0];
	const layers = new Map<string, Object3D>(root.children.map((o) => [o.userData.name ?? o.name, o]));
	const what = new Map<Object3D, string>();
	for (const o of layers.values()) o.traverse((c) => what.set(c, (o.userData.what as string) ?? o.name));
	scene.add(root);
	const size = new Box3().setFromObject(root);

	// the silicon it stands on: drawn, 3 µm thick; a wafer is hundreds
	const slab = new Mesh(new BoxGeometry(size.max.x - size.min.x + 3, 3, size.max.z - size.min.z + 3), new MeshStandardMaterial({ color: new Color('#9aa0aa'), roughness: 0.9 }));
	slab.position.set((size.max.x + size.min.x) / 2, size.min.y - 1.5, (size.max.z + size.min.z) / 2);
	what.set(slab, 'the silicon underneath');
	scene.add(slab);

	const camera = new PerspectiveCamera(FOV, 1, 1, 2000);
	let now: Pose = { ...start, at: [...start.at] };
	let frame = 0;
	const draw = () => {
		frame = 0;
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		if (!w || !h) return;
		const p = renderer.getPixelRatio();
		if (canvas.width !== Math.floor(w * p) || canvas.height !== Math.floor(h * p)) renderer.setSize(w, h, false);
		camera.aspect = w / h;
		// the pose's width always fits: on a tall, narrow frame the camera stands further back
		const far = now.width / (2 * Math.tan((FOV / 2) * (Math.PI / 180)) * camera.aspect);
		const a = (now.turn * Math.PI) / 180;
		const e = (now.up * Math.PI) / 180;
		const at = new Vector3(...now.at);
		camera.position.set(at.x + far * Math.sin(a) * Math.cos(e), at.y + far * Math.sin(e), at.z + far * Math.cos(a) * Math.cos(e));
		camera.near = far / 50;
		camera.far = far * 4;
		camera.lookAt(at);
		camera.updateProjectionMatrix();
		renderer.render(scene, camera);
	};
	const redraw = () => {
		frame ||= requestAnimationFrame(draw);
	};
	new ResizeObserver(redraw).observe(canvas);

	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	const set = (p: Pose) => {
		now = { turn: p.turn, up: clamp(p.up, 4, 89), at: p.at, width: clamp(p.width, 6, 220) };
		redraw();
	};
	let glide = 0;
	const ray = new Raycaster();
	draw();

	return {
		show(id, on) {
			for (const l of groups.find((g) => g.id === id)?.layers ?? []) {
				const o = layers.get(l);
				if (o) o.visible = on;
			}
			redraw();
		},
		apart(t) {
			groups.forEach((g, k) => {
				for (const l of g.layers) {
					const o = layers.get(l);
					if (o) o.position.y = LIFT * k * t;
				}
			});
			redraw();
		},
		pose(p, soft = false) {
			cancelAnimationFrame(glide);
			const from = { ...now, at: [...now.at] as Pose['at'] };
			const to = { ...from, ...p };
			if (!soft || matchMedia('(prefers-reduced-motion: reduce)').matches) return set(to);
			to.turn = from.turn + ((((to.turn - from.turn) % 360) + 540) % 360) - 180; // the short way round
			const t0 = performance.now();
			const mix = (a: number, b: number, k: number) => a + (b - a) * k;
			const tick = (t: number) => {
				const u = clamp((t - t0) / 600, 0, 1);
				const k = u * u * (3 - 2 * u);
				set({ turn: mix(from.turn, to.turn, k), up: mix(from.up, to.up, k), width: mix(from.width, to.width, k), at: from.at.map((v, i) => mix(v, to.at[i], k)) as Pose['at'] });
				if (u < 1) glide = requestAnimationFrame(tick);
			};
			glide = requestAnimationFrame(tick);
		},
		turn(dTurn, dUp) {
			cancelAnimationFrame(glide);
			set({ ...now, turn: now.turn + dTurn, up: now.up + dUp });
		},
		zoom(f) {
			cancelAnimationFrame(glide);
			set({ ...now, width: now.width / f });
		},
		name(x, y) {
			ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
			// three.js tests hidden objects too: take the first hit whose whole line of parents is shown
			const seen = (o: Object3D | null): boolean => !o || (o.visible && seen(o.parent));
			const hit = ray.intersectObjects([root, slab], true).find((h) => seen(h.object));
			return hit ? (what.get(hit.object) ?? null) : null;
		},
		current: () => now,
	};
}
