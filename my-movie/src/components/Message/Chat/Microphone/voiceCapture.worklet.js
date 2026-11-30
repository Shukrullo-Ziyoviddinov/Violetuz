class VoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.active = true;
    this.buffer = new Float32Array(2048);
    this.used = 0;
    this.port.onmessage = ({ data }) => {
      this.active = data === 'resume';
      if (!this.active) {
        this.flush();
        this.port.postMessage('paused');
      }
    };
  }

  flush() {
    if (!this.used) return;
    const samples = this.buffer.slice(0, this.used);
    this.port.postMessage(samples, [samples.buffer]);
    this.used = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!this.active || !channel) return true;
    for (let offset = 0; offset < channel.length;) {
      const count = Math.min(channel.length - offset, this.buffer.length - this.used);
      this.buffer.set(channel.subarray(offset, offset + count), this.used);
      this.used += count;
      offset += count;
      if (this.used === this.buffer.length) this.flush();
    }
    return true;
  }
}

registerProcessor('chat-voice-capture', VoiceCapture);

