// Qwen2.5-0.5B-Instruct (Apache 2.0), pinned GGUF, served by the model publisher.
// Inference uses wllama 2.4.0 (MIT), single-threaded WebAssembly in a worker.
import { Wllama } from '../vendor/wllama/index.js';
import { snapshot } from './assistant.js';

const url = 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_0.gguf';
let engine;

export async function start(progress) {
  if (engine) return;
  const llm = new Wllama({
    'single-thread/wllama.wasm': new URL('../vendor/wllama/wllama.wasm', import.meta.url).href
  });
  try {
    await llm.loadModelFromUrl(url, {
      n_ctx: 2048, n_threads: 1,
      progressCallback: ({loaded,total}) => progress(Math.floor(100*loaded/(total || 428730208)))
    });
    engine = llm;
  } catch (error) {
    await llm.exit().catch(() => {});
    throw error;
  }
}

export async function generate(question, state, history, update) {
  if (!engine) throw new Error('Start local AI first');
  const data = snapshot(state);
  const system = 'You are the RescueMesh project assistant. Answer in two short sentences in English using only the following facts. This is a synthetic food rescue simulation, not a real delivery. Restaurants list surplus. Seva Kitchen can accept 25 meals and 15 more in a recovery window. Hope Tiffin rejects milk and accepts 15 dairy-free meals. SwiftSeva evaluates transport. If Hope withdraws, dispatch stops. Recalculate to use Seva’s second window. A human must approve each new plan. Browser agents need permission to contact independent partner websites. You can only explain. Never claim to dispatch, certify safety or change data. Current plan: ' + JSON.stringify(data);
  const turn = (role,text) => '<|im_start|>' + role + '\n' + text.replaceAll('<|','').slice(0,1200) + '<|im_end|>\n';
  const prompt = turn('system',system) + history.slice(-2).map(t=>turn(t.role,t.content.slice(0,420))).join('') +
    turn('user',question) + '<|im_start|>assistant\n';
  const result = await engine.createCompletion(prompt,{
    nPredict: 135, sampling: { temp: 0.2, top_p: 0.85 }, stopTokens:[151645,151643],
    onNewToken: (_,piece,text) => update(text)
  });
  if (!result.trim()) throw new Error('Empty generation');
  return result.trim();
}
