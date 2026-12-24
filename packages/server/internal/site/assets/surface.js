// One full-screen triangle samples the same material before, inside and after
// the throat. The fragment shader computes the intersection in world space.
import {CELL_SIZE} from "./hover-grid.js";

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
    ["resolution","view","anchor","clock","pull","opening","flight","aim","relief","contactGain","highlight"]
      .map(name => [name, gl.getUniformLocation(program, name)]),
  );
  // One signed height per fixed grid cell; this texture is only a few KB.
  const strokes = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, strokes);
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST);
  }
  gl.uniform1i(gl.getUniformLocation(program, "strokes"), 0);
  function resize(w, h, hover) {
    const dpr = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(1_500_000 / (w*h)));
    canvas.width = Math.max(1, Math.round(w*dpr));
    canvas.height = Math.max(1, Math.round(h*dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform.resolution, canvas.width, canvas.height);
    gl.uniform2f(uniform.view, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, hover.cols, hover.rows, 0, gl.RED, gl.FLOAT, null);
  }
  function paint(time, center, pose, hover, gain) {
    gl.uniform1f(uniform.clock, time);
    gl.uniform2f(uniform.anchor, center.x, center.y);
    gl.uniform1f(uniform.pull, pose.pull);
    gl.uniform1f(uniform.opening, pose.opening);
    gl.uniform1f(uniform.flight, pose.flight);
    gl.uniform1f(uniform.aim, pose.aim);
    gl.uniform1f(uniform.relief, pose.relief);
    gl.uniform1f(uniform.contactGain, gain);
    const {lit, light} = hover;
    gl.uniform3f(uniform.highlight,
      lit ? lit.x-hover.cols/2 : 0, lit ? lit.y-hover.rows/2 : 0, light*light*(3-2*light));
    if (hover.dirty) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, hover.cols, hover.rows, gl.RED, gl.FLOAT, hover.levels);
      hover.dirty = false;
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {resize, paint};
}
