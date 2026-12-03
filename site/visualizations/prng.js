/** Deterministic pseudo-random numbers for reproducible demonstrations.
 *  Not cryptographic and independent of Math.random, so a seed always
 *  reproduces the same figure and automated tests never flake.
 */

/** Uniform generator on [0,1) (mulberry32-style 32-bit state update). */
export function createUniform(seed) {
  if(!Number.isInteger(seed)||seed<0||seed>4294967295) throw new RangeError('Seed must be a uint32.');
  let state=seed>>>0;
  return function rand(){
    state=(state+0x6D2B79F5)>>>0;
    let t=state;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

/** Standard normal draws via the Box–Muller cosine branch.
 *  The first uniform is floored at 1e-12 so log(0) cannot occur; this
 *  truncates |Z| at about 7.4, a probability below 1e-12 per draw.
 */
export function createNormal(seed) {
  const rand=createUniform(seed);
  return function normal(){return Math.sqrt(-2*Math.log(Math.max(rand(),1e-12)))*Math.cos(2*Math.PI*rand());};
}
