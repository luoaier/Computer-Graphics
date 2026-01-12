#version 330 core

// =========================================================
// 1. 輸入與輸出 (Interpolated from Vertex Shader)
// =========================================================
in vec3 vPosWorld;      // 世界空間中的頂點位置
in vec3 vNormalWorld;   // 世界空間中的法向量
in vec2 vTexcoord;      // 紋理座標

out vec4 FragColor;     // 最終輸出的像素顏色

// =========================================================
// 2. Uniform
// =========================================================

// --- 除錯與視覺化 ---
uniform vec3 bboxCenter;
uniform vec3 bboxExtent;

// --- 材質屬性 (Material Properties) ---
uniform vec3 Ka;        // 環境光反射係數 (Ambient)
uniform vec3 Kd;        // 漫反射係數 (Diffuse)
uniform vec3 Ks;        // 鏡面反射係數 (Specular)
uniform float Ns;       // 高光集中度 (Shininess)

// --- 紋理貼圖 ---
uniform sampler2D mapKd; 
uniform int hasMapKd;    

// --- 相機與環境 ---
uniform vec3 cameraPos; 
uniform vec3 ambientLight; 

// --- 平行光 (Directional Light) ---
uniform vec3 dirLightDir;      
uniform vec3 dirLightRadiance; 

// --- 點光源 (Point Light) ---
uniform vec3 pointLightPos;      
uniform vec3 pointLightIntensity; 

// --- 聚光燈 (Spot Light) ---
uniform vec3 spotLightPos;        
uniform vec3 spotLightDir;        
uniform vec3 spotLightIntensity;  
uniform float spotLightCosFalloff; 
uniform float spotLightCosTotal;   

void main()
{
    // ---------------------------------------------------------
    // STEP 1: 向量
    // ---------------------------------------------------------
    vec3 N = normalize(vNormalWorld);           
    vec3 V = normalize(cameraPos - vPosWorld);  

    // 決定漫反射顏色：如果有貼圖就採樣，沒有就用材質純色 Kd
    vec3 effectiveKd = (hasMapKd != 0) ? texture(mapKd, vTexcoord).rgb : Kd;

    // ---------------------------------------------------------
    // STEP 2: 環境光 (Ambient)
    // ---------------------------------------------------------
    vec3 color = Ka * ambientLight;

    // ---------------------------------------------------------
    // STEP 3: 平行光 (Directional Light)
    // ---------------------------------------------------------
    vec3 L_dir = normalize(-dirLightDir); 

    float diff_dir = max(dot(N, L_dir), 0.0); 

    vec3 H_dir = normalize(L_dir + V); 
    float spec_dir = pow(max(dot(N, H_dir), 0.0), Ns); 

    color += dirLightRadiance * (effectiveKd * diff_dir + Ks * spec_dir);

    // ---------------------------------------------------------
    // STEP 4: 點光源 (Point Light) 
    // ---------------------------------------------------------
    vec3 L_point = normalize(pointLightPos - vPosWorld);
    float dist_point = length(pointLightPos - vPosWorld);
    
    float att_point = 1.0 / (dist_point * dist_point);

    float diff_point = max(dot(N, L_point), 0.0);

    vec3 R_point = reflect(-L_point, N);
    float spec_point = pow(max(dot(R_point, V), 0.0), Ns);

    color += att_point * pointLightIntensity * (effectiveKd * diff_point + Ks * spec_point);

    // ---------------------------------------------------------
    // STEP 5: 聚光燈 (Spot Light)
    // ---------------------------------------------------------
    vec3 Ls = normalize(vPosWorld - spotLightPos); 
    vec3 D = normalize(spotLightDir);              
    float theta = dot(Ls, D);                      

    float epsilon = spotLightCosFalloff - spotLightCosTotal;
    float spotFactor = clamp((theta - spotLightCosTotal) / epsilon, 0.0, 1.0);

    spotFactor = pow(spotFactor, 6.0);

    float dist = length(spotLightPos - vPosWorld);
    float att = 1.0 / (dist * dist);

    vec3 L = normalize(spotLightPos - vPosWorld);
    float diff = max(dot(N, L), 0.0);

    vec3 R = reflect(-L, N);
    float spec = pow(max(dot(R, V), 0.0), Ns);

    color += spotFactor * att * spotLightIntensity * (effectiveKd * diff + Ks * spec);

    // ---------------------------------------------------------
    // STEP 6: 最終輸出
    // ---------------------------------------------------------
    FragColor = vec4(color, 1.0); 
}