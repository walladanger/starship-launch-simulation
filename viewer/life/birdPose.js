/* How a wing moves: bends at the shoulder, elbow and wrist, on the graphics card.
 *
 * flap = [phase, amplitude, fold, glide lift], one per bird:
 *   phase      radians; the wing is highest at 0 and lowest at pi
 *   amplitude  radians of shoulder swing either side of level
 *   fold       0 = stretched, 1 = drawn in for a fast glide or a dive
 *   glide lift radians the wings are held above level (a vulture's shallow V)
 */
export const POSE_GLSL = /* glsl */ `
  attribute vec4 aRig;   // kind, elbow weight, wrist weight, flex
  attribute vec4 aVane;  // wing side, feather length, width, underside share
  attribute vec4 aFlap;
  uniform vec3 uS, uE, uW;
  void turnZ(inout vec3 p, inout vec3 n, vec3 o, float a) {
    float c = cos(a), s = sin(a); p -= o;
    p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y) ; p += o;
    n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
  }
  void turnY(inout vec3 p, inout vec3 n, vec3 o, float a) {
    float c = cos(a), s = sin(a); p -= o;
    p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); p += o;
    n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  }
  void turnX(inout vec3 p, inout vec3 n, vec3 o, float a) {
    float c = cos(a), s = sin(a); p -= o;
    p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p += o;
    n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
  }
  void birdPose(inout vec3 p, inout vec3 n) {
    float side = aVane.x;
    if (side == 0.0) return;
    p.x *= side; n.x *= side;
    float ph = aFlap.x, amp = aFlap.y, we = aRig.y, ww = aRig.z;
    float up = max(-sin(ph), 0.0); up = up * up * (3.0 - 2.0 * up) * amp;
    float fold = aFlap.z;
    p.y += aRig.w * (0.10 + amp * 0.75 * sin(ph));                        // feathers bend with the load
    turnX(p, n, uW, ww * amp * 0.38 * sin(ph));                          // hand twists nose-down on the downstroke
    turnY(p, n, uW, ww * (fold * 1.25 + up * 0.62));                     // wrist closes
    turnZ(p, n, uW, ww * (amp * 0.42 * cos(ph - 1.05) - up * 0.55 - aFlap.w * 0.35));
    turnY(p, n, uE, -we * (fold * 1.05 + up * 0.50));                    // elbow closes
    turnZ(p, n, uE, we * (amp * 0.25 * cos(ph - 0.5) - 0.04));
    turnY(p, n, uS, fold * 0.52 + up * 0.20);
    turnZ(p, n, uS, amp * (cos(ph) + 0.12) + aFlap.w);
    p.x *= side; n.x *= side;
  }
`;
