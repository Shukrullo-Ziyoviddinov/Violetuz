export const VOICE_MAX_SECONDS = 60;

// Estimate speech level using active 20 ms windows, then apply one gain
// to the whole take so the volume stays steady between words.
function voiceGain(chunks, sampleRate) {
  const windowSize = Math.round(sampleRate * 0.02);
  const noiseFloor = 0.002;
  let peak = 0;
  let energy = 0;
  let frames = 0;
  let activeEnergy = 0;
  let activeFrames = 0;

  const finishWindow = () => {
    if (frames && energy / frames >= noiseFloor ** 2) {
      activeEnergy += energy;
      activeFrames += frames;
    }
    energy = 0;
    frames = 0;
  };

  for (const chunk of chunks) {
    for (const sample of chunk) {
      peak = Math.max(peak, Math.abs(sample));
      energy += sample * sample;
      frames++;
      if (frames === windowSize) finishWindow();
    }
  }
  finishWindow();
  if (!activeFrames) return 1;
  const rms = Math.sqrt(activeEnergy / activeFrames);
  return Math.max(1, Math.min(8, 0.12 / rms, 0.9 / peak));
}

export function makeVoiceWav(chunks, count, sampleRate) {
  const wav = new DataView(new ArrayBuffer(44 + count * 2));
  wav.setUint32(0, 0x52494646);
  wav.setUint32(4, wav.byteLength - 8, true);
  wav.setUint32(8, 0x57415645);
  wav.setUint32(12, 0x666d7420);
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, sampleRate, true);
  wav.setUint32(28, sampleRate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461);
  wav.setUint32(40, count * 2, true);
  const gain = voiceGain(chunks, sampleRate);
  let offset = 44;
  for (const chunk of chunks) {
    for (const sample of chunk) {
      const value = Math.max(-1, Math.min(1, sample * gain));
      wav.setInt16(offset, value * (value < 0 ? 32768 : 32767), true);
      offset += 2;
    }
  }
  return new Blob([wav], { type: 'audio/wav' });
}

export function voiceTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

