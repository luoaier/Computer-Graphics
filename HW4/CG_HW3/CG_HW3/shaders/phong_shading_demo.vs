#version 330 core

layout (location = 0) in vec3 Position;
layout (location = 1) in vec3 Normal;
layout (location = 2) in vec2 Texcoord;

uniform mat4 worldMatrix;
uniform mat4 normalMatrix; // 請確保 C++ 傳入的是 transpose(inverse(worldMatrix))
uniform mat4 MVP;

// 把資料傳給 Fragment Shader 進行插值
out vec3 vPosWorld;    // 世界座標下的頂點位置
out vec3 vNormalWorld; // 世界座標下的法向量
out vec2 vTexcoord;

void main()
{
    // 計算最終裁切空間座標
    gl_Position = MVP * vec4(Position, 1.0);

    // 計算世界座標 (World Space)
    vec4 tempPos = worldMatrix * vec4(Position, 1.0);
    vPosWorld = tempPos.xyz;

    // 計算世界座標下的法向量 (只要旋轉縮放，不要平移)
    vNormalWorld = normalize((normalMatrix * vec4(Normal, 0.0)).xyz);

    vTexcoord = Texcoord;
}