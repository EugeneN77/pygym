package bridgehold.render

import com.badlogic.gdx.Application.ApplicationType
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.graphics.glutils.ShaderProgram

/** All shader code. Written once for phones (OpenGL ES 3.0) and desktop (OpenGL 3.3). */
object Shaders {
    fun make(name: String, vertex: String, fragment: String): ShaderProgram {
        val header = if (Gdx.app.type == ApplicationType.Desktop) "#version 330 core\n"
        else "#version 300 es\nprecision highp float;\nprecision highp int;\n"
        val shader = ShaderProgram(header + vertex, header + "out vec4 o_color;\n" + fragment)
        check(shader.isCompiled) { "shader $name: ${shader.log}" }
        return shader
    }

    private const val FOG = """
uniform vec3 u_fog;
uniform vec3 u_eye;
float fogAt(vec3 p) { return 0.75 * smoothstep(48.0, 105.0, distance(p, u_eye)); }
"""

    /** Lit figures, drawn many at a time. Walking, falling and hit flashes happen here. */
    fun solid() = make(
        "solid",
        """
in vec3 a_position; in vec3 a_normal; in vec4 a_color; in vec2 a_limb;
in vec4 i_place; // x, z, turn, size
in vec4 i_look;  // walk phase, white flash, height, lean
in vec4 i_tint;  // colour, opacity
uniform mat4 u_view; uniform vec3 u_light; uniform vec3 u_sun; uniform vec3 u_sky; uniform vec3 u_ground;
uniform float u_shadow;
out vec4 v_color; out float v_fog;
$FOG
vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
void main() {
    vec3 p = a_position; vec3 n = a_normal;
    float swing = a_limb.y * sin(i_look.x);
    p.y -= a_limb.x; p.yz = turn(p.yz, swing); p.y += a_limb.x; n.yz = turn(n.yz, swing);
    p.yz = turn(p.yz, i_look.w); n.yz = turn(n.yz, i_look.w);
    float c = cos(i_place.z), s = sin(i_place.z);
    p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
    p *= i_place.w;
    p += vec3(i_place.x, i_look.z + 0.05 * i_place.w * abs(cos(i_look.x)) * step(0.001, abs(i_look.x)), i_place.y);
    vec3 base = a_color.rgb * mix(vec3(1.0), i_tint.rgb, a_color.a);
    if (u_shadow > 0.5) {
        float up = max(p.y, 0.0);
        p.xz -= u_light.xz / u_light.y * up;
        p.y = 0.02;
        v_color = vec4(0.05, 0.05, 0.14, 0.36);
        v_fog = 0.0;
    } else {
        v_fog = fogAt(p);
        if (dot(n, n) < 0.01) {
            v_color = vec4(base, i_tint.a);
        } else {
            vec3 toEye = normalize(u_eye - p);
            float sun = max(dot(n, -u_light), 0.0);
            vec3 around = mix(u_ground, u_sky, n.y * 0.5 + 0.5);
            float rim = pow(1.0 - max(dot(n, toEye), 0.0), 3.0);
            float shine = pow(max(dot(n, normalize(toEye - u_light)), 0.0), 24.0);
            vec3 lit = base * (around * 0.72 + u_sun * sun * 0.95) + u_sky * rim * 0.28 + u_sun * shine * 0.18;
            v_color = vec4(lit, i_tint.a);
        }
        v_color.rgb = mix(v_color.rgb, vec3(1.35), i_look.y);
    }
    gl_Position = u_view * vec4(p, 1.0);
}""",
        """
in vec4 v_color; in float v_fog;
uniform vec3 u_fog;
void main() { o_color = vec4(mix(v_color.rgb, u_fog, v_fog), v_color.a); }""",
    )

    /** The bridge surface. The side lanes are tinted so they read as separate tracks. */
    fun deck() = make(
        "deck",
        """
in vec3 a_position; in vec2 a_lane;
uniform mat4 u_view;
out vec3 v_world; out vec2 v_lane;
void main() { v_world = a_position; v_lane = a_lane; gl_Position = u_view * vec4(a_position, 1.0); }""",
        """
in vec3 v_world; in vec2 v_lane;
uniform sampler2D u_texture; uniform vec3 u_deck; uniform vec3 u_leftLane; uniform vec3 u_rightLane; uniform vec3 u_sun;
$FOG
void main() {
    vec3 slab = texture(u_texture, v_world.xz / 8.0).rgb;
    float side = smoothstep(0.985, 1.015, abs(v_lane.x));
    vec3 lane = v_lane.x < 0.0 ? u_leftLane : u_rightLane;
    vec3 colour = slab * mix(u_deck, u_deck * lane, side) * (0.72 + 0.28 * u_sun);
    float kerb = 1.0 - smoothstep(0.0, 0.09, abs(abs(v_lane.x) - 1.0));
    float rail = smoothstep(1.6, 1.95, abs(v_lane.x));
    colour *= 1.0 - 0.3 * kerb - 0.35 * rail;
    o_color = vec4(mix(colour, u_fog, fogAt(v_world)), 1.0);
}""",
    )

    fun water() = make(
        "water",
        """
in vec3 a_position;
uniform mat4 u_view;
out vec3 v_world;
void main() { v_world = a_position; gl_Position = u_view * vec4(a_position, 1.0); }""",
        """
in vec3 v_world;
uniform sampler2D u_texture; uniform vec3 u_deep; uniform vec3 u_shallow; uniform vec3 u_foam; uniform float u_time;
$FOG
void main() {
    vec2 at = v_world.xz / 26.0;
    float a = texture(u_texture, at + vec2(u_time * 0.010, u_time * 0.016)).r;
    float b = texture(u_texture, at * 1.35 - vec2(u_time * 0.013, u_time * 0.006)).g;
    float swell = texture(u_texture, at * 0.35 + vec2(0.0, u_time * 0.006)).b;
    vec3 colour = mix(u_deep, u_shallow, swell);
    colour = mix(colour, u_foam, smoothstep(0.45, 1.25, a + b) * 0.55);
    o_color = vec4(mix(colour, u_fog, fogAt(v_world)), 1.0);
}""",
    )

    /** The curved multiplier banners. */
    fun gate() = make(
        "gate",
        """
in vec3 a_position; in vec2 a_texCoord0;
uniform mat4 u_view;
out vec2 v_at;
void main() { v_at = a_texCoord0; gl_Position = u_view * vec4(a_position, 1.0); }""",
        """
in vec2 v_at;
uniform float u_lit; uniform float u_flash; uniform float u_time; uniform float u_ratio;
void main() {
    vec2 edge = min(v_at, 1.0 - v_at) * vec2(u_ratio, 1.0);
    float border = 1.0 - smoothstep(0.05, 0.09, min(edge.x, edge.y));
    float sheen = smoothstep(0.86, 1.0, sin((v_at.x * u_ratio - v_at.y * 0.6) * 1.6 - u_time * 1.8));
    vec3 blue = mix(vec3(0.07, 0.27, 0.86), vec3(0.24, 0.62, 1.0), v_at.y) + sheen * 0.16;
    vec3 grey = mix(vec3(0.45, 0.46, 0.50), vec3(0.72, 0.72, 0.75), v_at.y);
    vec3 colour = mix(grey, blue, u_lit);
    colour = mix(colour, mix(vec3(0.88), vec3(0.55, 0.93, 1.0), u_lit), border);
    colour = mix(colour, vec3(0.93, 0.80, 1.0), u_flash * 0.75);
    o_color = vec4(colour, mix(0.92, 0.86, u_lit));
}""",
    )

    fun text() = make(
        "text",
        """
in vec3 a_position; in vec4 a_color; in vec2 a_texCoord0;
uniform mat4 u_view;
out vec2 v_at; out vec4 v_color;
void main() { v_at = a_texCoord0; v_color = a_color; gl_Position = u_view * vec4(a_position, 1.0); }""",
        """
in vec2 v_at; in vec4 v_color;
uniform sampler2D u_texture;
void main() { o_color = texture(u_texture, v_at) * v_color; if (o_color.a < 0.02) discard; }""",
    )

    /** Flat pictures and text, for libGDX's SpriteBatch. */
    fun sprites() = make(
        "sprites",
        """
in vec4 a_position; in vec4 a_color; in vec2 a_texCoord0;
uniform mat4 u_projTrans;
out vec2 v_at; out vec4 v_color;
void main() { v_at = a_texCoord0; v_color = a_color; v_color.a *= 255.0 / 254.0; gl_Position = u_projTrans * a_position; }""",
        """
in vec2 v_at; in vec4 v_color;
uniform sampler2D u_texture;
void main() { o_color = texture(u_texture, v_at) * v_color; }""",
    )

    /** Soft glowing shapes: bullets, sparks, smoke and flashes. */
    fun glow() = make(
        "glow",
        """
in vec2 a_corner;
in vec4 i_at;    // position, turn
in vec4 i_shape; // length, width, 1 to lie flat along the bridge or 0 to face the camera, hardness
in vec4 i_colour; // alpha 0 adds light, alpha 1 covers what is behind
uniform mat4 u_view; uniform vec3 u_right; uniform vec3 u_up;
out vec2 v_at; out vec4 v_color; out float v_hard;
void main() {
    float c = cos(i_at.w), s = sin(i_at.w);
    vec2 local = a_corner * i_shape.xy;
    vec2 spun = vec2(c * local.x - s * local.y, s * local.x + c * local.y);
    vec3 flatAt = vec3(spun.x, 0.0, -spun.y);
    vec3 facing = u_right * spun.x + u_up * spun.y;
    v_at = a_corner * 2.0; v_color = i_colour; v_hard = i_shape.w;
    gl_Position = u_view * vec4(i_at.xyz + mix(facing, flatAt, i_shape.z), 1.0);
}""",
        """
in vec2 v_at; in vec4 v_color; in float v_hard;
void main() {
    float d = dot(v_at, v_at);
    float soft = max(0.0, 1.0 - d); soft *= soft;
    float hard = 1.0 - smoothstep(0.75, 1.0, d);
    float amount = mix(soft, hard, v_hard);
    float core = mix(pow(soft, 4.0), 0.0, max(v_hard, v_color.a));
    o_color = vec4((v_color.rgb + core * 0.8) * amount, v_color.a * amount);
}""",
    )
}
