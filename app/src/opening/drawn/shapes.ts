/** Where every point goes, and the two shadow pictures. */
const INST = /* glsl */`
#ifdef USE_INSTANCING
#define WM (modelMatrix*instanceMatrix)
#else
#define WM modelMatrix
#endif
`
export const nearVS = INST + /* glsl */`
in float aEdge;out vec3 vP,vN,vO;out float vSeed,vEdge,vSize;
void main(){mat4 m=WM;mat3 r=mat3(m);vec4 w=m*vec4(position,1.);vP=w.xyz;vN=normalize(inverse(transpose(r))*normal);vec3 s=vec3(length(r[0]),length(r[1]),length(r[2]));vO=position*s;vSize=max(s.x,s.z);vSeed=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);vEdge=aEdge;gl_Position=projectionMatrix*viewMatrix*w;}`
export const farVS = /* glsl */`uniform sampler2D uH;uniform vec4 uBox;out vec3 vP;out vec2 vU;void main(){vec3 p=position;vU=(p.xz-uBox.xy)/(uBox.zw-uBox.xy);p.y=textureLod(uH,vU,0.).r;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
export const treeVS = INST + /* glsl */`uniform float uTime;out vec3 vP,vN;out vec2 vU;out float vS;void main(){mat4 m=WM;vec4 w=m*vec4(position,1.);vS=fract(sin(dot(m[3].xz,vec2(12.98,78.23)))*43758.5);w.x+=sin(uTime*.6+vS*20.)*.012*position.y*position.y*length(m[1].xyz);vP=w.xyz;vN=normalize(mat3(m)*normal);vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`
export const flameVS = /* glsl */`uniform vec3 uAt;uniform float uH;out vec2 vUv;void main(){vUv=uv;vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vec3 p=uAt+r*(uv.x-.5)*uH*.9+vec3(0,1,0)*(uv.y-.14)*uH*1.25;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
export const distFS = /* glsl */`in vec3 vP;uniform vec3 uFrom;out vec4 o;void main(){o=vec4(length(vP-uFrom),0,0,1);}`
export const zFS = /* glsl */`out vec4 o;void main(){o=vec4(gl_FragCoord.z,0,0,1);}`
