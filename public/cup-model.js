'use strict';

// A lathed paper cup with cylindrical UV coordinates and a separate, shaded lid.
function createCupModel(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return null;

  function shader(type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(compiled));
    return compiled;
  }

  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 uv;
    uniform vec2 turn;
    varying vec3 lightNormal;
    varying vec2 texturePoint;
    void main() {
      float a = turn.x;
      float b = turn.y;
      mat3 yaw = mat3(cos(a),0.,sin(a), 0.,1.,0., -sin(a),0.,cos(a));
      mat3 pitch = mat3(1.,0.,0., 0.,cos(b),sin(b), 0.,-sin(b),cos(b));
      vec3 p = pitch * yaw * position;
      gl_Position = vec4(p.x * .76, p.y * .885, -p.z * .4, 1.);
      lightNormal = pitch * yaw * normal;
      texturePoint = uv;
    }
  `));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D artwork;
    uniform bool paper;
    uniform vec3 solid;
    varying vec3 lightNormal;
    varying vec2 texturePoint;
    void main() {
      vec3 n = normalize(lightNormal);
      float light = .61 + .39 * max(0., dot(n, normalize(vec3(-.55,.75,1.))));
      vec3 color = paper ? texture2D(artwork,texturePoint).rgb : solid;
      gl_FragColor = vec4(color * light, 1.);
    }
  `));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const turn = gl.getUniformLocation(program, 'turn');
  const paper = gl.getUniformLocation(program, 'paper');
  const solid = gl.getUniformLocation(program, 'solid');
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.enable(gl.DEPTH_TEST);

  function mesh(vertices, color) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    return { buffer, count: vertices.length / 8, color };
  }

  function ring(lower, upper, color, center = [0, 0], flat = 0) {
    const vertices = [];
    const slope = Math.atan2(lower[0] - upper[0], upper[1] - lower[1]);
    function vertex(point, u) {
      const angle = (u - .5) * 2 * Math.PI;
      const x = Math.sin(angle);
      const z = Math.cos(angle);
      vertices.push(point[0] * x + center[0], point[1], point[0] * z + center[1],
        flat ? 0 : x * Math.cos(slope), flat || Math.sin(slope),
        flat ? 0 : z * Math.cos(slope), u, point[2] ?? 0);
    }
    for (let i = 0; i < 96; i++) {
      const a = i / 96;
      const b = (i + 1) / 96;
      vertex(lower, a); vertex(upper, a); vertex(upper, b);
      vertex(lower, a); vertex(upper, b); vertex(lower, b);
    }
    return mesh(vertices, color);
  }

  const brown = [.35, .206, .153];
  const meshes = [
    ring([.45, -.8, 1], [.61, .56, 0], null),
    ring([.45, -.8], [0, -.8], [.9, .85, .75], [0, 0], -1),
    ring([.645, .54], [.665, .62], brown),
    ring([.665, .62], [.64, .685], [.46, .28, .205]),
    ring([.64, .685], [.59, .81], brown),
    ring([.59, .81], [0, .81], [.45, .275, .205], [0, 0], 1),
    ring([.073, .813], [0, .813], [.12, .07, .05], [.23, .33], 1)
  ];
  const attributes = [['position', 3, 0], ['normal', 3, 12], ['uv', 2, 24]].map(
    ([name, size, offset]) => [gl.getAttribLocation(program, name), size, offset]
  );

  return {
    render(artwork, yaw, pitch, refresh) {
      if (refresh) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, artwork);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(turn, yaw * Math.PI / 180, pitch);
      for (const { buffer, count, color } of meshes) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const [index, size, offset] of attributes) {
          gl.enableVertexAttribArray(index);
          gl.vertexAttribPointer(index, size, gl.FLOAT, false, 32, offset);
        }
        gl.uniform1i(paper, color === null);
        if (color) gl.uniform3fv(solid, color);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
    }
  };
}
