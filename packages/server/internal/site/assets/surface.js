// One full-screen triangle samples the same material before, inside and after
// the throat. The fragment shader computes the intersection in world space.
export const CELL_SIZE = .050;

export async function makeSurface(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power",
  });
  if (!gl) return null;
  const response = await fetch(new URL("./fabric.frag", import.meta.url));
  if (!response.ok) throw new Error("Cannot load the surface shader");
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `#version 300 es
    const vec2 p[3] = vec2[3](vec2(-1,-1), vec2(3,-1), vec2(-1,3));
    void main() { gl_Position = vec4(p[gl_VertexID], 0, 1); }`);
  attach(gl.FRAGMENT_SHADER, await response.text());
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.uniform1f(gl.getUniformLocation(program, "cellSize"), CELL_SIZE);
  const uniform = Object.fromEntries(
    ["resolution","view","anchor","clock","pull","opening","flight","aim","relief","hover"]
      .map(name => [name, gl.getUniformLocation(program, name)]),
  );
  function resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(1_500_000 / (w*h)));
    canvas.width = Math.max(1, Math.round(w*dpr));
    canvas.height = Math.max(1, Math.round(h*dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform.resolution, canvas.width, canvas.height);
    gl.uniform2f(uniform.view, w, h);
  }
  function paint(time, center, pose, pointer) {
    gl.uniform1f(uniform.clock, time);
    gl.uniform2f(uniform.anchor, center.x, center.y);
    gl.uniform1f(uniform.pull, pose.pull);
    gl.uniform1f(uniform.opening, pose.opening);
    gl.uniform1f(uniform.flight, pose.flight);
    gl.uniform1f(uniform.aim, pose.aim);
    gl.uniform1f(uniform.relief, pose.relief);
    gl.uniform3f(uniform.hover, pointer.x, pointer.y, pointer.power);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {resize, paint};
}
