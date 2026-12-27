#version 330 core

in vec3 vPosWorld;
in vec3 vNormalWorld;
in vec2 vTexcoord;

out vec4 FragColor;
// --- Debug: for world-position visualization ---
uniform vec3 bboxCenter;
uniform vec3 bboxExtent;

// --- Material ---
uniform vec3 Ka;
uniform vec3 Kd;
uniform vec3 Ks;
uniform float Ns;

// --- Texture ---
uniform sampler2D mapKd;
uniform int hasMapKd;

// --- Camera ---
uniform vec3 cameraPos; 

// --- Lights ---
uniform vec3 ambientLight;

// Directional Light
uniform vec3 dirLightDir;
uniform vec3 dirLightRadiance;

// Point Light
uniform vec3 pointLightPos;
uniform vec3 pointLightIntensity;

// Spot Light 
uniform vec3 spotLightPos;
uniform vec3 spotLightDir;
uniform vec3 spotLightIntensity;
uniform float spotLightCosFalloff; 
uniform float spotLightCosTotal;   

void main()
{
    // =========================
    // 1. 準備基本資料
    // =========================
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPos - vPosWorld);

    vec3 effectiveKd = (hasMapKd != 0) ? texture(mapKd, vTexcoord).rgb : Kd;

    // =========================
    // 2. Ambient
    // =========================
    vec3 color = Ka * ambientLight*1.5;

// =========================
    // 3. Directional Light (Blinn-Phong 進階版)
    // =========================
    vec3 L_dir = normalize(-dirLightDir);

    // --- 漫反射部分 (一樣不變) ---
    float diff_dir = max(dot(N, L_dir), 0.0); 

    // --- 高光部分 (改用 Blinn-Phong 半向量公式) ---
    // 1. 計算半向量 H (Halfway Vector)
    // 公式：vH = bisector(vL, vE) = (vL + vE) / ||vL + vE||
    vec3 H_dir = normalize(L_dir + V); 

    // 2. 算 H 與 法向量 N 的夾角餘弦：max(0, N · H)^n
    // 講義提到：這比 Phong 算的反射 R 更穩定、更快喔！
    float spec_dir = pow(max(dot(N, H_dir), 0.0), Ns); 

    // --- 最終合成 ---
    color += dirLightRadiance * (effectiveKd * diff_dir + Ks * spec_dir);

    // =========================
    // 4. Point Light
    // =========================
    vec3 L_point = normalize(pointLightPos - vPosWorld);
    float dist_point = length(pointLightPos - vPosWorld);
    float att_point = 1.0 / (dist_point * dist_point);

    float diff_point = max(dot(N, L_point), 0.0);

    vec3 R_point = reflect(-L_point, N);
    float spec_point = pow(max(dot(R_point, V), 0.0), Ns);

    color += att_point * pointLightIntensity * (effectiveKd * diff_point + Ks * spec_point);


    // =========================
    // 5. Spot Light
    // =========================

    // 光 → 點（判斷是否在錐體內）
    vec3 Ls = normalize(vPosWorld - spotLightPos);

    // 光軸方向（光 → 外）
    vec3 D = normalize(spotLightDir);

    // cos(theta)
    float theta = dot(Ls, D);

    // 內外錐
    float epsilon = spotLightCosFalloff - spotLightCosTotal;
    float spotFactor = clamp(
        (theta - spotLightCosTotal) / epsilon,
        0.0, 1.0
    );

    // 讓光斑集中（一定要有）
    spotFactor = pow(spotFactor, 6.0);

    // 距離衰減
    float dist = length(spotLightPos - vPosWorld);
    float att  = 1.0 / (dist * dist);

    // 點 → 光（算 lighting）
    vec3 L = normalize(spotLightPos - vPosWorld);
    float diff = max(dot(N, L), 0.0);

    vec3 R = reflect(-L, N);
    float spec = pow(max(dot(R, V), 0.0), Ns);

    // 合成
    color +=
        spotFactor *
        att *
        spotLightIntensity *
        (effectiveKd * diff + Ks * spec);


    // =========================
    // 5. Output
    // =========================
    //FragColor = vec4(color, 1.0);

// 在 main() 的最後面...

 // =========================
    // 最終輸出 (原本的)
    // =========================
    FragColor = vec4(color, 1.0); // 先註解掉這一行

}
