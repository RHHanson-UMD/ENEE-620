/** Pure engine: covariance geometry and the independent-component
 *  representation of a two-dimensional Gaussian random vector.
 *
 *  Conventions (stated once, used everywhere):
 *  - X = [X1, X2]^T is real-valued with mean vector mu and covariance
 *    R = E[(X - mu)(X - mu)^T]  (the course writes Cov[X] = R).
 *  - Matrices are row-major arrays [[r11, r12], [r21, r22]].
 *  - Eigenvalues are sorted lambda1 >= lambda2; eigenvectors are the columns
 *    of an orthogonal Q with det Q = +1 and Q[0][0] >= 0 (rotation by theta,
 *    theta in (-pi/2, pi/2]).
 *  - Rank here is the NUMERICAL rank: eigenvalues at or below the tolerance
 *    tau = 1e-10 * lambda1 (relative, so invariant under rescaling R) are treated as zero. This is a decision, not a
 *    theorem: an eigenvalue in (0, tau] may be genuine (R is then mathematically
 *    positive definite) or round-off from an exactly singular R. The computed
 *    eigenvalues are always returned unchanged as lambdaComputed, and
 *    belowTolerance flags a strictly positive eigenvalue that was zeroed.
 *  - The representation factor is P = Q * diag(d1, d2) with d_i = sqrt(lambda_i)
 *    for i <= rank and d_i = 1 otherwise, so P is always NONSINGULAR and
 *    R = P diag(I_r, 0) P^T. P is orthogonal only when every d_i = 1.
 *  No DOM access: every function is deterministic given its arguments.
 */
import {createNormal,createUniform} from './prng.js';
import {erfA,ERF_MAX_ERROR} from './numerics.js';

const REL_TOL=1e-10;

function finite(...values){return values.every(v=>typeof v==='number'&&Number.isFinite(v));}
function assertMatrix(R){
  if(!Array.isArray(R)||R.length!==2||!R.every(row=>Array.isArray(row)&&row.length===2)) throw new RangeError('Covariance must be a 2x2 array.');
  if(!finite(R[0][0],R[0][1],R[1][0],R[1][1])) throw new RangeError('Covariance entries must be finite numbers.');
}
function assertVector(v,name){
  if(!Array.isArray(v)||v.length!==2||!finite(v[0],v[1])) throw new RangeError(`${name} must be two finite numbers.`);
}
// Relative scale (largest entry), so symmetry and repeated-eigenvalue checks do not change when R is rescaled.
function scaleOf(R){return Math.max(Math.abs(R[0][0]),Math.abs(R[1][1]),Math.abs(R[0][1]),Math.abs(R[1][0]));}

/** Build R from standard deviations and correlation coefficient.
 *  sigma_i >= 0; -1 <= rho <= 1. When a standard deviation is zero the
 *  correlation coefficient is undefined; the covariance is then 0 whatever rho is.
 */
export function covarianceFromParams({sigma1=1,sigma2=1,rho=0}={}) {
  if(!finite(sigma1,sigma2,rho)) throw new RangeError('Parameters must be finite numbers.');
  if(sigma1<0||sigma2<0) throw new RangeError('Standard deviations must be nonnegative.');
  if(rho< -1||rho>1) throw new RangeError('Correlation must satisfy -1 <= rho <= 1.');
  const c=rho*sigma1*sigma2;
  return [[sigma1*sigma1,c],[c,sigma2*sigma2]];
}

/** Closed-form eigendecomposition of a real symmetric 2x2 matrix. */
export function eigenSymmetric2(R) {
  assertMatrix(R);
  const [[a,b],[b2,c]]=R;
  if(Math.abs(b-b2)>1e-12*scaleOf(R)) throw new RangeError('Matrix must be symmetric.');
  const m=(a+c)/2, d=Math.hypot((a-c)/2,b);
  const lambda1=m+d;
  const det=a*c-b*b;
  // m - d loses precision when lambda2 << lambda1; det / lambda1 does not.
  const lambda2=lambda1>0?det/lambda1:m-d;
  let theta=d===0?0:0.5*Math.atan2(2*b,a-c);
  if(theta<=-Math.PI/2) theta+=Math.PI;
  const cs=Math.cos(theta), sn=Math.sin(theta);
  return {lambda:[lambda1,lambda2],theta,Q:[[cs,-sn],[sn,cs]],repeated:d<=REL_TOL*scaleOf(R),trace:a+c,det};
}

/** Classify a 2x2 matrix as a covariance candidate.
 *  kind: 'not-symmetric' | 'indefinite' | 'positive-definite' | 'singular'.
 *  valid is true exactly for the last two (symmetric positive semidefinite).
 */
export function classifyCovariance(R) {
  assertMatrix(R);
  if(Math.abs(R[0][1]-R[1][0])>1e-12*scaleOf(R)) return {valid:false,kind:'not-symmetric',rank:null,reason:'A covariance matrix is symmetric: Cov(X1,X2) = Cov(X2,X1).'};
  const e=eigenSymmetric2(R);
  // Relative to the largest eigenvalue: lambda2 = det/lambda1 carries round-off of order eps*lambda1, far below
  // 1e-10*lambda1, and rescaling R by c > 0 leaves the rank decision unchanged. R = 0 gives tol = 0 and rank 0.
  const tol=REL_TOL*Math.abs(e.lambda[0]);
  if(e.lambda[1]< -tol) {
    const why=R[0][0]<0||R[1][1]<0?'a diagonal entry (a variance) is negative':'the off-diagonal entry is too large: r12^2 > r11 r22 violates the Cauchy-Schwarz inequality';
    return {valid:false,kind:'indefinite',rank:null,lambda:e.lambda,reason:`Not positive semidefinite: ${why}, so some u^T R u would be a negative variance.`};
  }
  const rank=e.lambda.filter(l=>l>tol).length;
  const belowTolerance=e.lambda.some(l=>l>0&&l<=tol);
  const qualifier=belowTolerance?` Note: a computed eigenvalue is strictly positive but at or below the tolerance ${tol.toExponential(1)}, so R is numerically singular; if that eigenvalue is genuine, R is mathematically positive definite with an extremely concentrated density.`:'';
  return {valid:true,kind:rank===2?'positive-definite':'singular',rank,numericalRank:rank,tolerance:tol,belowTolerance,
    lambda:e.lambda.map(l=>l>tol?l:0),lambdaComputed:e.lambda.slice(),
    reason:(rank===2?'Positive definite: an ordinary joint density exists.':`Singular (numerical rank ${rank}): X lives on a ${rank===1?'line':'single point'} and has no two-dimensional density.`)+qualifier};
}

/** Representation R = P diag(I_r, 0) P^T with nonsingular P, and Z = P^{-1}(X - mu). */
export function representation(R) {
  const cls=classifyCovariance(R);
  if(!cls.valid) throw new RangeError(cls.reason);
  const e=eigenSymmetric2(R);
  const lambda=cls.lambda, r=cls.rank;
  const d=lambda.map((l,i)=>i<r?Math.sqrt(l):1);
  const Q=e.Q;
  const P=[[Q[0][0]*d[0],Q[0][1]*d[1]],[Q[1][0]*d[0],Q[1][1]*d[1]]];
  // P^{-1} = diag(1/d) Q^T, exact because Q is orthogonal.
  const Pinv=[[Q[0][0]/d[0],Q[1][0]/d[0]],[Q[0][1]/d[1],Q[1][1]/d[1]]];
  const detP=d[0]*d[1]; // det Q = +1 by construction
  // Reconstruction R_hat = P diag(I_r, 0) P^T drops eigenvalues below the tolerance,
  // so it differs from R by at most the dropped eigenvalues (reported, not hidden).
  const Rhat=[[0,0],[0,0]];
  for(let i=0;i<r;i++) for(let a=0;a<2;a++) for(let b=0;b<2;b++) Rhat[a][b]+=P[a][i]*P[b][i];
  const reconstructionError=Math.max(...[0,1].flatMap(a=>[0,1].map(b=>Math.abs(Rhat[a][b]-R[a][b]))));
  return {R,lambda,rank:r,numericalRank:r,tolerance:cls.tolerance,belowTolerance:cls.belowTolerance,lambdaComputed:cls.lambdaComputed,
    reconstruction:Rhat,reconstructionError,kind:cls.kind,Q,theta:e.theta,d,P,Pinv,detP,
    zCovariance:[[r>=1?1:0,0],[0,r>=2?1:0]],
    pIsOrthogonal:d.every(x=>Math.abs(x-1)<=1e-12)};
}

export function matMul(A,B){return [[A[0][0]*B[0][0]+A[0][1]*B[1][0],A[0][0]*B[0][1]+A[0][1]*B[1][1]],[A[1][0]*B[0][0]+A[1][1]*B[1][0],A[1][0]*B[0][1]+A[1][1]*B[1][1]]];}
export function transpose(A){return [[A[0][0],A[1][0]],[A[0][1],A[1][1]]];}
export function matVec(A,v){return [A[0][0]*v[0]+A[0][1]*v[1],A[1][0]*v[0]+A[1][1]*v[1]];}

/** Joint PDF f_X(x); returns null when R is numerically singular. For an exactly singular R no
 *  density exists. If R was only numerically singular (belowTolerance), a density exists
 *  mathematically but is not evaluated, because it would be dominated by round-off. */
export function gaussianDensity(x,mu,R) {
  assertVector(x,'x');assertVector(mu,'mu');
  const cls=classifyCovariance(R);
  if(!cls.valid) throw new RangeError(cls.reason);
  if(cls.rank<2) return null;
  const [[a,b],[,c]]=R, det=a*c-b*b;
  const u=x[0]-mu[0], v=x[1]-mu[1];
  const q=(c*u*u-2*b*u*v+a*v*v)/det;
  return Math.exp(-q/2)/(2*Math.PI*Math.sqrt(det));
}

/** Boundary of {x : sum_{i<=r} z_i^2 <= k^2}, z = P^{-1}(x - mu).
 *  Full rank: an ellipse with semi-axes k sqrt(lambda_i) along the eigenvectors.
 *  Rank 1: the segment mu +/- k sqrt(lambda1) q1. Rank 0: the single point mu.
 */
export function contour(mu,rep,k=1,steps=96) {
  assertVector(mu,'mu');
  if(!finite(k)||k<0) throw new RangeError('k must be a nonnegative number.');
  if(!Number.isInteger(steps)||steps<4||steps>2000) throw new RangeError('steps must be an integer 4..2000.');
  const pts=[];
  for(let i=0;i<=steps;i++){
    const t=2*Math.PI*i/steps;
    const z=[rep.rank>=1?k*Math.cos(t):0,rep.rank>=2?k*Math.sin(t):0];
    const x=matVec(rep.P,z);
    pts.push([mu[0]+x[0],mu[1]+x[1]]);
  }
  return pts;
}

/** Abramowitz & Stegun 7.1.26 approximation to the error function, |error| <= 1.5e-7 (shared in numerics.js).
 *  Results that use it are exact formulas evaluated numerically, not exact values. This wrapper keeps
 *  this engine's contract of rejecting non-finite input. */
export {ERF_MAX_ERROR};
export function erf(x) {
  if(!finite(x)) throw new RangeError('erf needs a finite number.');
  return erfA(x);
}

/** P( sum_{i<=r} Z_i^2 <= k^2 ) for r independent N(0,1) components:
 *  chi-square with r degrees of freedom. r=2: 1 - exp(-k^2/2) (evaluated to machine precision);
 *  r=1: erf(k/sqrt 2), evaluated with the approximation above (absolute error <= ERF_MAX_ERROR).
 */
export function coverageProbability(k,rank) {
  if(!finite(k)||k<0) throw new RangeError('k must be a nonnegative number.');
  if(rank===2) return 1-Math.exp(-k*k/2);
  if(rank===1) return erf(k/Math.SQRT2);
  if(rank===0) return 1;
  throw new RangeError('rank must be 0, 1 or 2.');
}

/** Seeded samples X = mu + P Z with Z_i ~ N(0,1) for i <= r and Z_i = 0 otherwise.
 *  Returns both coordinates so the plots can show X and the recovered Z = P^{-1}(X - mu).
 */
export function sampleRepresentation(mu,rep,count=400,seed=620) {
  assertVector(mu,'mu');
  if(!Number.isInteger(count)||count<1||count>50000) throw new RangeError('Sample count must be an integer 1..50000.');
  const normal=createNormal(seed);
  const out=[];
  for(let i=0;i<count;i++){
    const z=[normal(),normal()];
    if(rep.rank<1) z[0]=0;
    if(rep.rank<2) z[1]=0;
    const px=matVec(rep.P,z);
    const x=[mu[0]+px[0],mu[1]+px[1]];
    const back=matVec(rep.Pinv,[x[0]-mu[0],x[1]-mu[1]]);
    out.push({x,z:back});
  }
  return out;
}

/** Unbiased (n - 1) sample covariance of 2-vectors; null for fewer than 2 points.
 *  Its rank is at most n - 1: with n = 2 points it is always singular, even for a full-rank R.
 *  For n >= 3 draws from a nonsingular Gaussian it is singular with probability zero in exact
 *  arithmetic; in floating point it can still be numerically singular when R is near singular. */
export function sampleCovariance(vectors) {
  const n=vectors.length;
  if(n<2) return null;
  const m=[0,0];
  for(const v of vectors){m[0]+=v[0];m[1]+=v[1];}
  m[0]/=n;m[1]/=n;
  let s11=0,s12=0,s22=0;
  for(const v of vectors){const a=v[0]-m[0],b=v[1]-m[1];s11+=a*a;s12+=a*b;s22+=b*b;}
  return {mean:m,cov:[[s11/(n-1),s12/(n-1)],[s12/(n-1),s22/(n-1)]]};
}

/** Fraction of samples whose recovered Z lies inside the k-level region. */
export function empiricalCoverage(samples,rep,k) {
  if(!samples.length) return null;
  let inside=0;
  for(const s of samples){
    const q=(rep.rank>=1?s.z[0]*s.z[0]:0)+(rep.rank>=2?s.z[1]*s.z[1]:0);
    if(q<=k*k*(1+1e-12)) inside++;
  }
  return inside/samples.length;
}

/** Numbered derivation for the step-through mode, filled with live numbers. */
export function derivationSteps(R,mu=[0,0]) {
  const rep=representation(R);
  const f=n=>{const v=Math.abs(n)<5e-10?0:n;return v.toFixed(3);};
  const M=A=>`[[${f(A[0][0])}, ${f(A[0][1])}], [${f(A[1][0])}, ${f(A[1][1])}]]`;
  const [l1,l2]=rep.lambda, r=rep.rank;
  const detR=R[0][0]*R[1][1]-R[0][1]*R[1][0];
  return [
    {title:'Start from the covariance',formula:`R = ${M(R)}`,detail:`R is symmetric. Its trace ${f(R[0][0]+R[1][1])} equals λ1 + λ2 and its determinant ${f(detR)} equals λ1·λ2.`},
    {title:'Diagonalize with an orthogonal Q',formula:`λ1 = ${f(l1)},  λ2 = ${f(l2)},  Q = ${M(rep.Q)}`,detail:`Eigenvalues solve λ² − (trace)λ + det = 0. The columns of Q are unit eigenvectors, so QᵀQ = I and R = Q diag(λ1, λ2) Qᵀ.`},
    {title:'Read off the rank',formula:`r = ${r}`,detail:r===2?'Both eigenvalues are positive, so R is positive definite.':r===1?'One eigenvalue is zero: R is singular and all variability lies along the first eigenvector.':'Both eigenvalues are zero: X equals its mean with probability one.'},
    {title:'Build a nonsingular P',formula:`P = Q diag(${f(rep.d[0])}, ${f(rep.d[1])}) = ${M(rep.P)}`,detail:`Scale each eigenvector by √λ, using 1 instead of √0 for zero eigenvalues so that P stays invertible (det P = ${f(rep.detP)}). Then R = P diag(I_r, 0) Pᵀ.${rep.pIsOrthogonal?' Here P happens to be orthogonal because every scale factor is 1.':' This P is not orthogonal: PᵀP = diag(d1², d2²) ≠ I.'}`},
    {title:'Change coordinates',formula:`Z = P⁻¹(X − μ),  P⁻¹ = ${M(rep.Pinv)}`,detail:'A linear map of a Gaussian vector is Gaussian, with Cov[Z] = P⁻¹ R (P⁻¹)ᵀ.'},
    {title:'Covariance of Z is diag(I_r, 0)',formula:`Cov[Z] = ${M(rep.zCovariance)}`,detail:'The characteristic function of Z factors into one term per coordinate, so the components are mutually independent: N(0,1) for j ≤ r and constant (variance 0) for j > r.'},
    {title:'Density, or no density',formula:r===2?`f_X(x) = exp(−½(x−μ)ᵀR⁻¹(x−μ)) / (2π√det R),  √det R = ${f(Math.sqrt(Math.max(0,detR)))} = |det P|`:'No density on ℝ²',detail:r===2?'Change variables x = μ + Pz: |det P⁻¹| = 1/√det R supplies the normalizing constant.':'The distribution puts probability 1 on a set of zero area, so no function f_X can integrate to it. The law is still Gaussian and is fully described by its characteristic function.'}
  ];
}

/** Original practice problem from a seed: integer covariance entries. */
export function practiceProblem(seed) {
  const rand=createUniform(seed);
  const pick=(lo,hi)=>lo+Math.floor(rand()*(hi-lo+1));
  const a=pick(1,6), c=pick(0,6);
  const maxB=Math.floor(Math.sqrt(a*c)); // b^2 <= ac keeps R positive semidefinite
  const perfectSquare=maxB*maxB===a*c;
  let b=perfectSquare&&pick(0,2)===0?maxB:pick(0,maxB); // about 1 in 3 squares give a singular R
  if(pick(0,1)===1) b=-b;
  const R=[[a,b],[b,c]];
  const rep=representation(R);
  return {R,answers:{lambda1:rep.lambda[0],lambda2:rep.lambda[1],rank:rep.rank,det:a*c-b*b,hasDensity:rep.rank===2}};
}

/** Accept an answer within an absolute tolerance of 0.01 or relative tolerance of 0.5%. */
export function checkNumeric(expected,given) {
  const g=typeof given==='string'?Number(given.trim()):given;
  if(typeof g!=='number'||!Number.isFinite(g)||(typeof given==='string'&&given.trim()==='')) return {ok:false,message:'Enter a number.'};
  const ok=Math.abs(g-expected)<=Math.max(0.01,0.005*Math.abs(expected));
  return {ok,message:ok?'Correct.':'Not yet. Try the hint.'};
}

// ---- practice text, solution and grading (moved from the page controller) ----

const fmtPractice = (n, d = 3) => (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d);

/** Answer controls of the practice form, in grading order. */
export const PRACTICE_FIELDS = [
  { id: 'ans-l1', label: 'Largest eigenvalue λ₁' },
  { id: 'ans-l2', label: 'Smallest eigenvalue λ₂' },
  { id: 'ans-det', label: 'det R' },
  { id: 'ans-rank', label: 'Rank r' },
];

/** Plain-text prompt for practiceProblem(seed): the matrix line the page shows. */
export function problemText(pr) {
  return `R = [[${pr.R[0][0]}, ${pr.R[0][1]}], [${pr.R[1][0]}, ${pr.R[1][1]}]]`;
}

/** Worked solution, one plain-text step per entry. */
export function solutionText(pr) {
  const [[a, b], [, c]] = pr.R, A = pr.answers, disc = (a + c) ** 2 - 4 * A.det;
  return [`trace = ${a + c}, det = ${a}·${c} − ${b * b} = ${A.det}.`,
    `λ = (${a + c} ± √${disc}) / 2, so λ₁ = ${fmtPractice(A.lambda1)} and λ₂ = ${fmtPractice(A.lambda2)}.`,
    `Rank ${A.rank}: ${A.hasDensity ? 'R is positive definite, so a Gaussian vector with this covariance has a joint density.' : 'R is singular, so a Gaussian vector with this covariance has no joint density on ℝ².'}`];
}

/** One boolean per PRACTICE_FIELDS entry, each through checkNumeric (0.01 absolute or 0.5% relative). */
export function grade(answers, raw) {
  return [answers.lambda1, answers.lambda2, answers.det, answers.rank].map((exp, i) => checkNumeric(exp, raw[i]).ok);
}

/** Fully correct raw entries, in PRACTICE_FIELDS order. */
export function answerKey(pr) {
  const A = pr.answers;
  return [A.lambda1, A.lambda2, A.det, A.rank].map(String);
}
