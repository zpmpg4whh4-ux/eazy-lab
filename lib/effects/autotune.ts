// Autotune de EAZY LAB: detección de tono por autocorrelación y corrección
// hacia la tonalidad del proyecto con un desplazador de tono granular
// (dos lecturas con retardo variable y crossfade), todo en un AudioWorklet.
//
// Es un autotune casero y honesto: en voces limpias y monofónicas pega la
// nota a la escala con el efecto robótico típico del trap/reguetón, pero no
// tiene la calidad ni la transparencia de un Antares/Melodyne comercial.
// Sin AudioWorklet (navegadores viejos) el efecto deja pasar la señal seca.

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

/** "F# menor" -> { root: 6, minor: true }. Sin coincidencia, C menor. */
export function parseKey(key: string): { root: number; minor: boolean } {
  const m = /^([A-G]#?)\s+(mayor|menor)$/.exec(key.trim());
  if (!m) return { root: 0, minor: true };
  return { root: Math.max(0, NOTE_NAMES.indexOf(m[1])), minor: m[2] === "menor" };
}

export const scalePitchClasses = (root: number, minor: boolean) =>
  (minor ? MINOR : MAJOR).map((i) => (root + i) % 12);

export const freqToMidi = (freq: number) => 69 + 12 * Math.log2(freq / 440);
export const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Nota MIDI de la escala más cercana a `freq`. */
export function nearestScaleMidi(freq: number, root: number, minor: boolean): number {
  const midi = freqToMidi(freq);
  const pcs = new Set(scalePitchClasses(root, minor));
  let best = Math.round(midi);
  let bestDist = Infinity;
  for (let candidate = Math.floor(midi) - 6; candidate <= Math.ceil(midi) + 6; candidate++) {
    if (!pcs.has(((candidate % 12) + 12) % 12)) continue;
    const dist = Math.abs(candidate - midi);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

/**
 * Razón de desplazamiento para corregir `freq` hacia la escala.
 * `amount` 0..1: cuánto se corrige (1 = pegar a la nota).
 * Se limita a ±2 semitonos: más allá, casi seguro es un error de detección.
 */
export function correctionRatio(freq: number, root: number, minor: boolean, amount: number, chromatic = false): number {
  if (!(freq > 0)) return 1;
  const target = chromatic ? Math.round(freqToMidi(freq)) : nearestScaleMidi(freq, root, minor);
  const semis = Math.max(-2, Math.min(2, target - freqToMidi(freq))) * Math.max(0, Math.min(1, amount));
  return Math.pow(2, semis / 12);
}

/**
 * Detección de tono por autocorrelación normalizada.
 * Devuelve Hz o 0 si no hay tono claro (silencio, ruido, consonantes).
 */
export function detectPitch(samples: Float32Array, sampleRate: number): number {
  const n = samples.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += samples[i] * samples[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.01) return 0;
  const minLag = Math.floor(sampleRate / 1400);
  const maxLag = Math.min(n - 1, Math.ceil(sampleRate / 65));
  const corrs = new Float32Array(maxLag + 2);
  let globalMax = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let energy = 0;
    for (let i = 0; i + lag < n; i++) {
      corr += samples[i] * samples[i + lag];
      energy += samples[i] * samples[i];
    }
    corrs[lag] = energy > 0 ? corr / energy : 0;
    if (corrs[lag] > globalMax) globalMax = corrs[lag];
  }
  if (globalMax < 0.55) return 0;
  // Primer pico local fuerte: el periodo real, no su múltiplo (octava abajo).
  let bestLag = 0;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (corrs[lag] >= 0.9 * globalMax && corrs[lag] >= corrs[lag - 1] && corrs[lag] >= corrs[lag + 1]) {
      bestLag = lag;
      break;
    }
  }
  if (!bestLag) return 0;
  // Interpolación parabólica para afinar el periodo.
  const at = (lag: number) => {
    let corr = 0;
    let energy = 0;
    for (let i = 0; i + lag < n; i++) {
      corr += samples[i] * samples[i + lag];
      energy += samples[i] * samples[i];
    }
    return energy > 0 ? corr / energy : 0;
  };
  const a = at(bestLag - 1);
  const b = at(bestLag);
  const c = at(bestLag + 1);
  const shift = a - c === 0 ? 0 : (0.5 * (a - c)) / (a - 2 * b + c);
  return sampleRate / (bestLag + shift);
}

// --- AudioWorklet -----------------------------------------------------------
// El procesador es autocontenido (no puede importar): repite la lógica de
// escala/detección en versión reducida. Si cambias una, cambia la otra.
const PROCESSOR = `
const MAJOR=[0,2,4,5,7,9,11],MINOR=[0,2,3,5,7,8,10];
class EazyAutotune extends AudioWorkletProcessor{
  static get parameterDescriptors(){return[
    {name:'retune',defaultValue:0.8,minValue:0,maxValue:1},
    {name:'amount',defaultValue:1,minValue:0,maxValue:1},
    {name:'mix',defaultValue:1,minValue:0,maxValue:1},
    {name:'root',defaultValue:0,minValue:0,maxValue:11},
    {name:'minor',defaultValue:1,minValue:0,maxValue:1},
    {name:'chromatic',defaultValue:0,minValue:0,maxValue:1},
  ];}
  constructor(){
    super();
    this.ring=new Float32Array(16384);this.write=0;
    this.analysis=new Float32Array(2048);this.aWrite=0;this.filled=0;this.sinceHop=0;
    this.ratio=1;this.target=1;this.phase=0;this.window=1024;
  }
  read(delay){
    const size=this.ring.length;
    let pos=(this.write-delay)%size;if(pos<0)pos+=size;
    const i=Math.floor(pos),f=pos-i;
    return this.ring[i]*(1-f)+this.ring[(i+1)%size]*f;
  }
  detect(root,minor,amount,chromatic){
    // Análisis a 1/4 de la frecuencia de muestreo: suficiente para la voz.
    const ds=4,n=512,sr=sampleRate/ds,x=new Float32Array(n);
    for(let i=0;i<n;i++){let s=0;for(let j=0;j<ds;j++)s+=this.analysis[(this.aWrite+i*ds+j)%2048];x[i]=s/ds;}
    let rms=0;for(let i=0;i<n;i++)rms+=x[i]*x[i];
    if(Math.sqrt(rms/n)<0.01)return 1;
    const minLag=Math.floor(sr/1400),maxLag=Math.min(n-1,Math.ceil(sr/65));
    const corrs=new Float32Array(maxLag+2);let globalMax=0;
    for(let lag=minLag;lag<=maxLag;lag++){
      let corr=0,energy=0;
      for(let i=0;i+lag<n;i++){corr+=x[i]*x[i+lag];energy+=x[i]*x[i];}
      corrs[lag]=energy>0?corr/energy:0;
      if(corrs[lag]>globalMax)globalMax=corrs[lag];
    }
    if(globalMax<0.55)return 1;
    let bestLag=0;
    for(let lag=minLag+1;lag<maxLag;lag++){
      if(corrs[lag]>=0.9*globalMax&&corrs[lag]>=corrs[lag-1]&&corrs[lag]>=corrs[lag+1]){bestLag=lag;break;}
    }
    if(!bestLag)return 1;
    const a=corrs[bestLag-1],b=corrs[bestLag],c=corrs[bestLag+1];
    const denom=a-2*b+c;
    const shift=denom===0?0:Math.max(-1,Math.min(1,0.5*(a-c)/denom));
    const freq=sr/(bestLag+shift);
    const midi=69+12*Math.log2(freq/440);
    const scale=(minor?MINOR:MAJOR).map(i=>(root+i)%12);
    let target=Math.round(midi),dist=1e9;
    if(chromatic)return Math.pow(2,Math.max(-2,Math.min(2,target-midi))*amount/12);
    for(let c=Math.floor(midi)-6;c<=Math.ceil(midi)+6;c++){
      if(!scale.includes(((c%12)+12)%12))continue;
      const d=Math.abs(c-midi);if(d<dist){dist=d;target=c;}
    }
    const semis=Math.max(-2,Math.min(2,target-midi))*amount;
    return Math.pow(2,semis/12);
  }
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];
    if(!input||!input[0]||!output||!output[0])return true;
    const retune=params.retune[0],amount=params.amount[0],mix=params.mix[0];
    const root=Math.round(params.root[0]),minor=params.minor[0]>0.5,chromatic=(params.chromatic?params.chromatic[0]:0)>0.5;
    const tau=0.005+Math.pow(1-retune,2)*0.35; // retune 1 = casi instantáneo (robótico)
    const coeff=Math.exp(-1/(tau*sampleRate));
    const frames=input[0].length;
    for(let i=0;i<frames;i++){
      let mono=0;for(const ch of input)mono+=ch[i];
      mono/=input.length;
      this.ring[this.write]=mono;
      this.analysis[this.aWrite]=mono;this.aWrite=(this.aWrite+1)%2048;
      if(++this.filled>=2048&&++this.sinceHop>=512){
        this.sinceHop=0;this.target=this.detect(root,minor,amount,chromatic);
      }
      this.ratio=this.target+(this.ratio-this.target)*coeff;
      // Desplazador granular: dos lecturas con retardo variable y crossfade.
      const W=this.window;
      this.phase+=((1-this.ratio)/W);
      this.phase-=Math.floor(this.phase);
      const p1=this.phase,p2=(this.phase+0.5)%1;
      const wet=this.read(p1*W+64)*Math.sin(Math.PI*p1)+this.read(p2*W+64)*Math.sin(Math.PI*p2);
      const dry=this.read(W/2+64);
      const y=dry*(1-mix)+wet*mix;
      for(const ch of output)ch[i]=y;
      this.write=(this.write+1)%this.ring.length;
    }
    return true;
  }
}
registerProcessor('eazy-autotune',EazyAutotune);
`;

const registered = new WeakSet<BaseAudioContext>();
const registering = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** Registra el procesador en un contexto. false = sin AudioWorklet (señal seca). */
export function registerAutotune(ctx: BaseAudioContext): Promise<boolean> {
  if (registered.has(ctx)) return Promise.resolve(true);
  let pending = registering.get(ctx);
  if (!pending) {
    pending = (async () => {
      try {
        if (!ctx.audioWorklet) return false;
        const url = URL.createObjectURL(new Blob([PROCESSOR], { type: "application/javascript" }));
        try {
          await ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        registered.add(ctx);
        return true;
      } catch {
        return false;
      }
    })();
    registering.set(ctx, pending);
  }
  return pending;
}

export const autotuneReady = (ctx: BaseAudioContext) => registered.has(ctx);
