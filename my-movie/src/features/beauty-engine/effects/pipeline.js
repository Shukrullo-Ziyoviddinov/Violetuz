import { gradeActive } from '../config/beautyConfig.js';
import { backgroundActive, backgroundFragment, blurFragment, hexToRgb } from './background.js';
import { createBackgroundPlate } from './backgroundPlate.js';
import { contourAmount } from './contour.js';
import { filterFragment } from './filter.js';
import { createFaceWarp } from './faceWarp.js';
import { faceShapeActive } from './faceShape.js';
import { createFeatureMask, fitSkinToFace, hairBuffer, splitSkin } from './featureMask.js';
import { lightAmount } from './light.js';
import { skinActive, skinRetouch, skinTone } from './skin.js';
import { beautyCompositeFragment, bilateralPassFragment, clearAmount, denoiseAmount, smoothAmount } from './smooth.js';

const VERT = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const BLIT = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const link = (gl, fragment) => {
  const vert = compile(gl, gl.VERTEX_SHADER, VERT);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragment);
  if (!vert || !frag) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.bindAttribLocation(program, 1, 'aUv');
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
};

const makeTexture = (gl) => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
};

const makeTarget = (gl) => ({
  texture: makeTexture(gl),
  framebuffer: gl.createFramebuffer(),
  width: 0,
  height: 0,
  ok: false,
});

const bindTarget = (gl, target, width, height) => {
  if (target.width === width && target.height === height && target.ok) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    return true;
  }
  target.width = width;
  target.height = height;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
  target.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  return target.ok;
};

export function effectsActive(beauty) {
  if (!beauty) return false;
  return (
    smoothAmount(beauty) > 0
    || skinActive(beauty)
    || lightAmount(beauty) > 0
    || contourAmount(beauty) > 0
    || clearAmount(beauty) > 0
    || denoiseAmount(beauty) > 0
  );
}

export function frameNeedsModel(beauty) {
  return effectsActive(beauty) || faceShapeActive(beauty);
}

export { fitSkinToFace, hairBuffer, splitSkin };

export function createEffectPipeline(gl) {
  const blit = link(gl, BLIT);
  const bilateralProgram = link(gl, bilateralPassFragment);
  const beautyProgram = link(gl, beautyCompositeFragment);
  const blurProgram = link(gl, blurFragment);
  const backgroundProgram = link(gl, backgroundFragment);
  const filterProgram = link(gl, filterFragment);
  if (!blit) return null;

  const uniformCache = new WeakMap();
  const loc = (program, name) => {
    let map = uniformCache.get(program);
    if (!map) {
      map = new Map();
      uniformCache.set(program, map);
    }
    if (map.has(name)) return map.get(name);
    const location = gl.getUniformLocation(program, name);
    map.set(name, location);
    return location;
  };

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 0, 0,
    1, -1, 1, 0,
    -1, 1, 0, 1,
    1, 1, 1, 1,
  ]), gl.STATIC_DRAW);

  const zeroByte = new Uint8Array([0]);
  const seedZeroMask = (texture) => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, zeroByte);
  };

  const source = makeTexture(gl);
  const mask = makeTexture(gl);
  const hair = makeTexture(gl);
  seedZeroMask(hair);
  const personTexture = makeTexture(gl);
  seedZeroMask(personTexture);
  const plateTexture = makeTexture(gl);

  const halfA = makeTarget(gl);
  const halfB = makeTarget(gl);
  const beautyTarget = makeTarget(gl);
  const blurTarget = makeTarget(gl);
  const hold = makeTarget(gl);
  const stage = makeTarget(gl);
  const featureMask = createFeatureMask();
  const faceWarp = createFaceWarp(gl);
  const plate = createBackgroundPlate();

  let width = 0;
  let height = 0;
  let lastHairPack = null;
  let lastPersonPack = null;

  const bindQuad = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  };

  const uploadImage = (texture, image) => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  };

  const uploadSingleMask = (texture, packed) => {
    if (!packed?.data?.length || !packed.width || !packed.height) {
      seedZeroMask(texture);
      return;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.LUMINANCE,
      packed.width,
      packed.height,
      0,
      gl.LUMINANCE,
      gl.UNSIGNED_BYTE,
      packed.data,
    );
  };

  const bindUnit = (program, name, texture, unit) => {
    const location = loc(program, name);
    if (!location) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  };

  const drawBlit = (input) => {
    gl.useProgram(blit);
    bindQuad();
    bindUnit(blit, 'uTex', input, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const drawBeauty = (beauty, meta, toScreen) => {
    if (!beautyProgram) return source;
    const s = smoothAmount(beauty);
    const r = skinRetouch(beauty);
    const t = skinTone(beauty);
    const b = lightAmount(beauty);
    const c = contourAmount(beauty);
    const cl = clearAmount(beauty);
    const dn = denoiseAmount(beauty);
    if (s + r + t + b + c + cl + dn <= 0) return source;

    let lowpassTex = source;
    const needsLowpass = s > 0 || r > 0 || cl > 0 || dn > 0;
    if (needsLowpass && bilateralProgram) {
      const halfW = Math.max(2, width >> 1);
      const halfH = Math.max(2, height >> 1);
      if (bindTarget(gl, halfA, halfW, halfH)) {
        gl.viewport(0, 0, halfW, halfH);
        gl.useProgram(bilateralProgram);
        bindQuad();
        bindUnit(bilateralProgram, 'uTex', source, 0);
        gl.uniform2f(loc(bilateralProgram, 'uStep'), 1.5 / halfW, 0);
        gl.uniform1f(loc(bilateralProgram, 'uRange'), 22.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        if (bindTarget(gl, halfB, halfW, halfH)) {
          gl.viewport(0, 0, halfW, halfH);
          bindUnit(bilateralProgram, 'uTex', halfA.texture, 0);
          gl.uniform2f(loc(bilateralProgram, 'uStep'), 0, 1.5 / halfH);
          gl.uniform1f(loc(bilateralProgram, 'uRange'), 22.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          lowpassTex = halfB.texture;
        }
      }
    }

    if (toScreen) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else if (!bindTarget(gl, beautyTarget, width, height)) {
      return source;
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(beautyProgram);
    bindQuad();
    bindUnit(beautyProgram, 'uSource', source, 0);
    bindUnit(beautyProgram, 'uLowpass', lowpassTex, 1);
    bindUnit(beautyProgram, 'uMask', mask, 2);
    bindUnit(beautyProgram, 'uHair', hair, 3);

    const mw = featureMask?.canvas?.width || 1;
    const mh = featureMask?.canvas?.height || 1;
    gl.uniform2f(loc(beautyProgram, 'uMaskTexel'), 1 / mw, 1 / mh);
    gl.uniform1f(loc(beautyProgram, 'uHasFace'), meta ? 1 : 0);
    gl.uniform1f(loc(beautyProgram, 'uSmooth'), s);
    gl.uniform1f(loc(beautyProgram, 'uRetouch'), r);
    gl.uniform1f(loc(beautyProgram, 'uTone'), t);
    gl.uniform1f(loc(beautyProgram, 'uBrighten'), b);
    gl.uniform1f(loc(beautyProgram, 'uContour'), c);
    gl.uniform1f(loc(beautyProgram, 'uClear'), cl);
    gl.uniform1f(loc(beautyProgram, 'uDenoise'), dn);
    gl.uniform1f(loc(beautyProgram, 'uAspect'), width / Math.max(1, height));

    const center = meta?.faceCenter || { x: 0.5, y: 0.5 };
    const size = meta?.faceSize || { w: 0.35, h: 0.45 };
    const axis = meta?.faceAxis || { cosA: 1, sinA: 0 };
    const samples = meta?.skinSamples || [center, center, center, center];
    gl.uniform2f(loc(beautyProgram, 'uFaceCenter'), center.x, center.y);
    gl.uniform2f(loc(beautyProgram, 'uFaceSize'), size.w, size.h);
    gl.uniform2f(loc(beautyProgram, 'uFaceAxis'), axis.cosA, axis.sinA);
    gl.uniform2f(loc(beautyProgram, 'uSkin0'), samples[0].x, samples[0].y);
    gl.uniform2f(loc(beautyProgram, 'uSkin1'), samples[1].x, samples[1].y);
    gl.uniform2f(loc(beautyProgram, 'uSkin2'), samples[2].x, samples[2].y);
    gl.uniform2f(loc(beautyProgram, 'uSkin3'), samples[3].x, samples[3].y);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return toScreen ? null : beautyTarget.texture;
  };

  const drawFilter = (input, grade) => {
    if (!filterProgram || !grade) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(filterProgram);
    bindQuad();
    bindUnit(filterProgram, 'uTex', input, 0);
    gl.uniform2f(loc(filterProgram, 'uTexel'), 1 / width, 1 / height);
    const unit = (name) => (grade[name] || 0) / 100;
    gl.uniform1f(loc(filterProgram, 'uBrightness'), unit('brightness'));
    gl.uniform1f(loc(filterProgram, 'uContrast'), unit('contrast'));
    gl.uniform1f(loc(filterProgram, 'uSaturation'), unit('saturation'));
    gl.uniform1f(loc(filterProgram, 'uExposure'), unit('exposure'));
    gl.uniform1f(loc(filterProgram, 'uTemperature'), unit('temperature'));
    gl.uniform1f(loc(filterProgram, 'uTint'), unit('tint'));
    gl.uniform1f(loc(filterProgram, 'uHighlights'), unit('highlights'));
    gl.uniform1f(loc(filterProgram, 'uShadows'), unit('shadows'));
    gl.uniform1f(loc(filterProgram, 'uGamma'), unit('gamma'));
    gl.uniform1f(loc(filterProgram, 'uVibrance'), unit('vibrance'));
    gl.uniform1f(loc(filterProgram, 'uSharpness'), unit('sharpness'));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };

  const drawBackground = (person, background, personPack, destination) => {
    if (!backgroundProgram || !personPack) return false;
    plate.sync(background);
    const mode = background.mode;
    const kind = mode === 'solid' ? 0 : (mode === 'gradient' ? 1 : 2);
    if (kind === 2 && mode === 'blur') {
      if (!blurProgram || !bindTarget(gl, blurTarget, width, height)) return false;
      gl.viewport(0, 0, width, height);
      gl.useProgram(blurProgram);
      bindQuad();
      bindUnit(blurProgram, 'uTex', source, 0);
      gl.uniform1f(loc(blurProgram, 'uAmount'), (background.amount || 0) / 100);
      gl.uniform2f(loc(blurProgram, 'uTexel'), 1 / width, 1 / height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (kind === 2) {
      const media = plate.source();
      if (!plate.ready(mode) || !media) return false;
      try {
        gl.bindTexture(gl.TEXTURE_2D, plateTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
      } catch {
        plate.block();
        return false;
      }
    }
    if (destination) {
      if (!bindTarget(gl, destination, width, height)) return false;
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(backgroundProgram);
    bindQuad();
    if (personPack !== lastPersonPack) {
      lastPersonPack = personPack;
      uploadSingleMask(personTexture, personPack);
    }
    bindUnit(backgroundProgram, 'uPerson', person, 0);
    bindUnit(backgroundProgram, 'uPlate', mode === 'blur' ? blurTarget.texture : plateTexture, 1);
    bindUnit(backgroundProgram, 'uMask', personTexture, 2);
    const colorA = hexToRgb(mode === 'gradient' ? background.from : background.color);
    const colorB = hexToRgb(background.to);
    gl.uniform3f(loc(backgroundProgram, 'uColorA'), colorA[0], colorA[1], colorA[2]);
    gl.uniform3f(loc(backgroundProgram, 'uColorB'), colorB[0], colorB[1], colorB[2]);
    gl.uniform1f(loc(backgroundProgram, 'uKind'), kind);
    gl.uniform2f(loc(backgroundProgram, 'uFrame'), width, height);
    const media = plate.source();
    const mediaWidth = media?.videoWidth || media?.naturalWidth || 0;
    const mediaHeight = media?.videoHeight || media?.naturalHeight || 0;
    gl.uniform2f(loc(backgroundProgram, 'uMedia'), mediaWidth, mediaHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };

  return {
    draw(video, beauty, landmarks, hairPack, scene = {}) {
      if (!width || !height) return false;
      const activeBeauty = effectsActive(beauty);
      const meta = activeBeauty && featureMask ? featureMask.paint(width, height, landmarks, scene.skin) : null;
      uploadImage(source, video);
      if (activeBeauty && featureMask) uploadImage(mask, featureMask.canvas);
      if (hairPack !== lastHairPack) {
        lastHairPack = hairPack || null;
        try {
          uploadSingleMask(hair, lastHairPack);
        } catch {
          seedZeroMask(hair);
        }
      }

      const background = scene.background;
      const personPack = scene.person;
      const grade = scene.grade;
      const needsGrade = gradeActive(grade);
      const replace = backgroundActive(background) && personPack && !plate.failed();
      const willWarp = Boolean(landmarks && faceWarp && faceShapeActive(beauty));
      const directBeauty = activeBeauty && !willWarp && !replace && !needsGrade;

      let current = source;
      if (activeBeauty) {
        const rendered = drawBeauty(beauty, meta, directBeauty);
        if (directBeauty && rendered === null) return true;
        if (rendered) current = rendered;
      }

      let picture = current;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      if (willWarp && (replace || needsGrade)) {
        if (bindTarget(gl, hold, width, height) && faceWarp.draw(current, landmarks, beauty)) {
          picture = hold.texture;
        }
      } else if (willWarp && faceWarp.draw(current, landmarks, beauty)) {
        return true;
      }
      if (replace && drawBackground(picture, background, personPack, needsGrade ? stage : null)) {
        if (!needsGrade) return true;
        picture = stage.texture;
      }
      if (needsGrade && drawFilter(picture, grade)) return true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      drawBlit(picture);
      return true;
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
    },

    destroy() {
      faceWarp?.destroy();
      featureMask?.destroy();
      plate.destroy();
      [blit, bilateralProgram, beautyProgram, blurProgram, backgroundProgram, filterProgram]
        .forEach((program) => {
          if (program) gl.deleteProgram(program);
        });
      gl.deleteBuffer(buffer);
      [
        source,
        mask,
        hair,
        plateTexture,
        personTexture,
        halfA.texture,
        halfB.texture,
        beautyTarget.texture,
        blurTarget.texture,
        hold.texture,
        stage.texture,
      ].forEach((texture) => gl.deleteTexture(texture));
      [halfA, halfB, beautyTarget, blurTarget, hold, stage]
        .forEach((target) => gl.deleteFramebuffer(target.framebuffer));
    },
  };
}
