// Bake static meshes by material to keep orbiting responsive on the full model.
function batchStatic(roots) {
  const buckets=new Map();
  function collect(object) {
    if (object.userData.dynamic || object.userData.noMerge || (Array.isArray(object.userData.colliders) && object.userData.colliders.length > 0)) return;
    if (object.isLineSegments || (object.isMesh && !Array.isArray(object.material) && !object.material.transparent)) {
      const type=object.isMesh?'mesh':'line';
      const zKey=window.HIKARI_LOCAL_DEV?(object.userData.__hikariZoneId||'core'):'';
      const key=[object.material.uuid,type,object.castShadow,object.receiveShadow,Boolean(object.geometry.attributes.color),zKey].join('/');
      if(!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(object);
    }
    for(const child of object.children) collect(child);
  }
  world.updateMatrixWorld(true);
  for(const root of roots) collect(root);
  const baked=group(world,0,0,0,'静态场景几何');
  for (const items of buckets.values()) {
    if(items.length<2) continue;
    const geometries=items.map(object=>{
      const geometry=object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      if(object.isMesh && !geometry.getAttribute('normal')) geometry.computeVertexNormals();
      if(object.isMesh && !geometry.getAttribute('uv')) {
        geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
      }
      for(const key in geometry.attributes) {
        if(!['position','normal','uv','color'].includes(key)) geometry.deleteAttribute(key);
      }
      geometry.clearGroups();
      return geometry;
    });
    const geometry=mergeGeometries(geometries);
    const first=items[0];
    if(!geometry) continue;
    const batch=first.isMesh?
      mesh(geometry,first.material,baked,first.castShadow,first.receiveShadow):
      new T.LineSegments(geometry,first.material);
    if(first.isLineSegments) baked.add(batch);
    batch.name=first.material.name || items[0].parent.name;
    if(window.HIKARI_LOCAL_DEV && first.userData.__hikariZoneId) batch.userData.__hikariZoneId=first.userData.__hikariZoneId;
    for(const item of items) {
      for(const child of [...item.children]) baked.attach(child);
      item.removeFromParent();
    }
  }
  const prune=(object)=>{
    for(const child of [...object.children]) {
      prune(child);
      if(child.isGroup && !child.children.length && !child.userData.noMerge && !child.userData.dynamic && !(Array.isArray(child.userData.colliders) && child.userData.colliders.length > 0)) child.removeFromParent();
    }
  };
  for(const root of roots) prune(root);
}

