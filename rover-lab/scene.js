import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';

const color = hex => new THREE.Color(hex);
const clamp = THREE.MathUtils.clamp;
function noise(x,y) { const v=Math.sin(x*127.1+y*311.7)*43758.5453; return v-Math.floor(v); }

export class RoverScene {
  constructor(container) {
    this.container=container;
    this.scene=new THREE.Scene();
    this.scene.background=color('#a99c89');
    this.scene.fog=new THREE.FogExp2('#a99c89',.014);
    this.camera=new THREE.PerspectiveCamera(43,1,.05,220);
    this.camera.up.set(0,0,1);
    this.camera.position.set(-8,-10,7);
    this.renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.05;
    container.appendChild(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.target.set(0,0,-.1);
    this.controls.enableDamping=true;this.controls.dampingFactor=.06;
    this.controls.maxPolarAngle=Math.PI*.47;this.controls.minDistance=3;this.controls.maxDistance=35;
    this.scene.add(new THREE.HemisphereLight('#ece5d3','#554231',1.5));
    const sun=new THREE.DirectionalLight('#fff0ce',3.2);
    sun.position.set(-10,-8,16);sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.1,far:60});
    sun.shadow.normalBias=.025;sun.shadow.bias=-.0001;
    this.scene.add(sun);
    this.world=new THREE.Group();this.scene.add(this.world);
    this.rover=this.makeRover();this.scene.add(this.rover);
    this.rays=new THREE.Group();this.scene.add(this.rays);
    for(let i=0;i<7;i++) {
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineBasicMaterial({color:'#70eee4',transparent:true,opacity:.8,depthTest:false,toneMapped:false}));
      const dot=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),new THREE.MeshBasicMaterial({color:'#a2fff2',toneMapped:false}));
      this.rays.add(line,dot);
    }
    this.pathLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#f6e8ba',transparent:true,opacity:.7}));
    this.scene.add(this.pathLine);
    this.targetPosition=new THREE.Vector3();this.targetQuaternion=new THREE.Quaternion();
    this.ready=false;this.clock=new THREE.Clock();
    new ResizeObserver(()=>this.resize()).observe(container);
    this.resize();this.animate();
  }
  resize(){const {width,height}=this.container.getBoundingClientRect();if(!width||!height)return;this.renderer.setSize(width,height);this.camera.aspect=width/height;this.camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(43/2))*Math.max(1,1.3/this.camera.aspect)));this.camera.updateProjectionMatrix();}
  makeRover(){
    const group=new THREE.Group();
    const shell=new THREE.MeshStandardMaterial({color:'#b7b5a5',metalness:.55,roughness:.5});
    const dark=new THREE.MeshStandardMaterial({color:'#252b28',roughness:.85,metalness:.15});
    const orange=new THREE.MeshStandardMaterial({color:'#df8639',metalness:.3,roughness:.55});
    const rubber=new THREE.MeshStandardMaterial({color:'#242722',roughness:.98});
    const silver=new THREE.MeshStandardMaterial({color:'#858f88',metalness:.8,roughness:.3});
    const box=(x,y,z,w,h,d,mat)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;};
    box(0,0,0,.66,.49,.2,shell);box(-.04,0,.112,.48,.43,.028,shell);
    box(.05,0,-.11,.48,.38,.06,dark);
    box(0,.249,-.022,.58,.014,.07,orange);box(0,-.249,-.022,.58,.014,.07,orange);
    box(.337,0,.02,.025,.39,.09,dark);
    const lightmat=new THREE.MeshStandardMaterial({color:'#fff1b4',emissive:'#ffca75',emissiveIntensity:2});
    box(.354,.17,.035,.012,.06,.022,lightmat);box(.354,-.17,.035,.012,.06,.022,lightmat);
    for(const y of [-.07,.07]) {
      const lens=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.017,16),new THREE.MeshStandardMaterial({color:'#6ad8e0',emissive:'#1e717a',emissiveIntensity:.6,metalness:.7,roughness:.15}));
      lens.rotation.z=Math.PI/2;lens.position.set(.357,y,.02);group.add(lens);
    }
    for(const x of [-.25,.25])for(const y of [-.18,.18]){
      const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.009,6),dark);bolt.rotation.x=Math.PI/2;bolt.position.set(x,y,.105);group.add(bolt);
    }
    const antenna=new THREE.Mesh(new THREE.CylinderGeometry(.008,.012,.43,8),dark);antenna.rotation.x=Math.PI/2;antenna.position.set(-.24,.17,.32);antenna.castShadow=true;group.add(antenna);
    const sensor=new THREE.Mesh(new THREE.CylinderGeometry(.065,.07,.065,24),silver);sensor.rotation.x=Math.PI/2;sensor.position.set(-.08,0,.16);group.add(sensor);
    this.wheels=[];
    for(const [x,y] of [[.25,.34],[-.25,.34],[.25,-.34],[-.25,-.34]]){
      const wheel=new THREE.Group();wheel.position.set(x,y,-.12);
      const tire=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.13,24),rubber);tire.castShadow=true;tire.receiveShadow=true;wheel.add(tire);
      for(let i=0;i<16;i++){
        const a=i/16*Math.PI*2;
        const tread=new THREE.Mesh(new THREE.BoxGeometry(.045,.135,.014),rubber);tread.position.set(.199*Math.sin(a),0,.199*Math.cos(a));tread.rotation.y=a;wheel.add(tread);
      }
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.095,.095,.138,12),silver);hub.castShadow=true;wheel.add(hub);
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.144,8),dark);wheel.add(cap);
      group.add(wheel);this.wheels.push(wheel);
      box(x,y*.66,-.10,.055,.23,.04,dark);
    }
    return group;
  }
  disposeWorld(){this.world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});this.world.clear();}
  terrainMesh(heights,half,outer=false){
    const n=heights.length,positions=[],colors=[],indices=[];
    const base=color('#9e7150'),dark=color('#664c38'),light=color('#c19367');
    for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
      const x=-half+2*half*ix/(n-1),y=-half+2*half*iy/(n-1),z=heights[iy][ix];
      positions.push(x,y,z);
      const c=base.clone().lerp(z<-.1?dark:light,clamp(Math.abs(z)*.22+noise(ix*.17,iy*.17)*.22,0,.8));
      c.multiplyScalar(.84+noise(ix,iy)*.27);colors.push(c.r,c.g,c.b);
      if(ix<n-1&&iy<n-1){
        if(outer&&Math.abs(x+.75)<7.5&&Math.abs(y+.75)<7.5)continue;
        const a=iy*n+ix,b=a+1,c2=a+n,d=c2+1;indices.push(a,b,d,a,d,c2);
      }
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:false}));mesh.receiveShadow=true;return mesh;
  }
  setScene(data){
    this.disposeWorld();this.world.add(this.terrainMesh(data.heights,data.half));
    const heights=[];const n=121,half=90;
    for(let iy=0;iy<n;iy++){const row=[];for(let ix=0;ix<n;ix++){
      const x=-half+2*half*ix/(n-1),y=-half+2*half*iy/(n-1),r=Math.hypot(x,y);
      const ramp=clamp((r-14)/17,0,1);row.push(-.06+ramp*(3+3*Math.sin(x*.14+Math.sin(y*.1))+2*Math.cos(y*.19)+noise(ix,iy)*2));
    }heights.push(row);}
    this.world.add(this.terrainMesh(heights,half,true));
    const boundaryPoints=[[-7.3,-7.3],[7.3,-7.3],[7.3,7.3],[-7.3,7.3],[-7.3,-7.3]].map(([x,y])=>new THREE.Vector3(x,y,.035));
    const boundary=new THREE.Line(new THREE.BufferGeometry().setFromPoints(boundaryPoints),new THREE.LineDashedMaterial({color:'#e5c99a',dashSize:.17,gapSize:.15,transparent:true,opacity:.35}));boundary.computeLineDistances();this.world.add(boundary);
    this.goal=new THREE.Group();this.goal.position.set(...data.goal);this.goal.position.z+=.025;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.45,.49,64),new THREE.MeshBasicMaterial({color:'#ffc46b',side:THREE.DoubleSide}));this.goal.add(ring);
    const ring2=new THREE.Mesh(new THREE.RingGeometry(.60,.61,64),new THREE.MeshBasicMaterial({color:'#ffc46b',side:THREE.DoubleSide,transparent:true,opacity:.45}));this.goal.add(ring2);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.2,16),new THREE.MeshBasicMaterial({color:'#ffbb5b',transparent:true,opacity:.7}));beam.rotation.x=Math.PI/2;beam.position.z=.6;this.goal.add(beam);
    const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.13),new THREE.MeshStandardMaterial({color:'#ffd991',emissive:'#ffae4a',emissiveIntensity:2,metalness:.2,roughness:.3}));gem.position.z=1.25;this.goal.add(gem);
    this.world.add(this.goal);this.path=[];this.pathLine.geometry.dispose();this.pathLine.geometry=new THREE.BufferGeometry();
    this.ready=false;
  }
  update(state){
    this.targetPosition.set(...state.position);
    const [w,x,y,z]=state.quaternion;this.targetQuaternion.set(x,y,z,w);
    if(!this.ready){this.rover.position.copy(this.targetPosition);this.rover.quaternion.copy(this.targetQuaternion);this.ready=true;}
    state.wheels.forEach((angle,i)=>this.wheels[i].rotation.y=angle);
    state.rays.forEach((ray,i)=>{
      const line=this.rays.children[i*2],dot=this.rays.children[i*2+1];
      line.geometry.setFromPoints([new THREE.Vector3(...ray.start),new THREE.Vector3(...ray.end)]);
      dot.position.set(...ray.end);dot.visible=ray.hit;
    });
    this.path.push(new THREE.Vector3(state.position[0],state.position[1],state.position[2]-.285));
    this.pathLine.geometry.dispose();this.pathLine.geometry=new THREE.BufferGeometry().setFromPoints(this.path);
  }
  toggleTop(top){this.camera.position.set(...(top?[0,-.1,22]:[-8,-10,7]));this.controls.target.set(0,0,0);this.controls.update();}
  animate(){requestAnimationFrame(()=>this.animate());const dt=Math.min(this.clock.getDelta(),.1);if(this.ready){this.rover.position.lerp(this.targetPosition,1-Math.exp(-dt*25));this.rover.quaternion.slerp(this.targetQuaternion,1-Math.exp(-dt*25));}this.controls.update();this.renderer.render(this.scene,this.camera);}
}
