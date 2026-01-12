//============================================================
//  主程式檔：HW1.cpp
//  功能：使用 FreeGLUT + GLEW + GLM 建立 OpenGL 視窗，
//       載入 OBJ 模型並顯示在螢幕上。
//============================================================
//------------------------------
// OpenGL 及 FreeGLUT 標頭
//------------------------------
#include <glew.h>
#include <freeglut.h>

//------------------------------
// GLM（OpenGL 數學函式庫）
//------------------------------
#include <glm.hpp>
#include <gtc/type_ptr.hpp>

//------------------------------
// C++ 標準函式庫
//------------------------------
#include <iostream>
#include <algorithm>
#include <vector>
#include <iomanip>

//------------------------------
// 自訂標頭：TriangleMesh 類別
// 用來載入 OBJ、建立 buffer、管理模型資料
//------------------------------
#include "TriangleMesh.h"


// ===== Dear ImGui =====(改)
// Dear ImGui
#include "imgui.h"
#include "imgui_impl_glut.h"
#include "imgui_impl_opengl2.h"

// 模型清單（顯示名）
static const char* kModelNames[] = {
    "Bunny.obj","Cube.obj","Forklift.obj","Gengar.obj","Koffing.obj","Polygons.obj","Teapot.obj","Triangles.obj"
};
static const char* kModelPaths[] = {
    "../../TestModels_HW1/Bunny.obj",
    "../../TestModels_HW1/Cube.obj",
    "../../TestModels_HW1/Forklift.obj",
    "../../TestModels_HW1/Gengar.obj",
    "../../TestModels_HW1/Koffing.obj",
    "../../TestModels_HW1/Polygons.obj",
    "../../TestModels_HW1/Teapot.obj",
    "../../TestModels_HW1/Triangles.obj"
};
static int g_CurrentModel = 3; // 預設 Gengar



//============================================================
// 全域變數
//============================================================
const int screenWidth = 600;   // 視窗寬度
const int screenHeight = 600;  // 視窗高度
TriangleMesh* mesh = nullptr;  // 指向目前載入的模型物件


//============================================================
// 函式前置宣告（GLUT callback 與初始化）
//============================================================
void SetupRenderState();
void SetupScene(const std::string&);
void ReleaseResources();
void RenderSceneCB();
void ReshapeCB(int, int);
void ProcessSpecialKeysCB(int, int, int);
void ProcessKeysCB(unsigned char, int, int);

void ImGuiInit();
void ImGuiShutdown();

// 垂直分隔線（適用所有 ImGui 版本的公有 API）
static void VSeparator(float height = 0.0f, float thickness = 1.0f, float padding = 8.0f)
{
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const ImVec2 p = ImGui::GetCursorScreenPos();
    const float h = (height > 0.0f) ? height : ImGui::GetTextLineHeightWithSpacing();
    const float x = p.x + padding * 0.5f;
    const ImU32 col = ImGui::GetColorU32(ImGuiCol_Separator);

    // 畫一條直線/細矩形
    dl->AddRectFilled(ImVec2(x, p.y + 4.0f), ImVec2(x + thickness, p.y + h - 4.0f), col);

    // 占位，讓之後的 SameLine() 有寬度可用
    ImGui::Dummy(ImVec2(padding, h));
    ImGui::SameLine();
}


//============================================================
// 函式：RenderSceneCB()
// 角色：GLUT 的顯示回呼（glutDisplayFunc）
// 功能：清除畫面並呼叫繪圖流程
//============================================================
void RenderSceneCB()
{
    if (!ImGui::GetCurrentContext()) return; // 保險
    // ===== ImGui：開始新的一幀 =====
    ImGui_ImplOpenGL2_NewFrame();
    ImGui_ImplGLUT_NewFrame();
    ImGui::NewFrame();

    // ===== 清除畫面 =====
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

    if (mesh && mesh->GetVBO() && mesh->GetIBO() && mesh->GetIndexCount() > 0) {
        glEnableClientState(GL_VERTEX_ARRAY);
        glEnableClientState(GL_NORMAL_ARRAY);
        glEnableClientState(GL_TEXTURE_COORD_ARRAY);
       
        glBindBuffer(GL_ARRAY_BUFFER, mesh->GetVBO());
        glVertexPointer(3, GL_FLOAT, TriangleMesh::Stride(),
            reinterpret_cast<const void*>(TriangleMesh::PositionOffsetBytes()));
        glNormalPointer(GL_FLOAT, TriangleMesh::Stride(),
            reinterpret_cast<const void*>(TriangleMesh::NormalOffsetBytes()));
        glTexCoordPointer(2, GL_FLOAT, TriangleMesh::Stride(),
            reinterpret_cast<const void*>(TriangleMesh::TexcoordOffsetBytes()));


        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, mesh->GetIBO());
        glDrawElements(GL_TRIANGLES, (GLsizei)mesh->GetIndexCount(), GL_UNSIGNED_INT, (const void*)0);

        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, 0);
        glBindBuffer(GL_ARRAY_BUFFER, 0);
        glDisableClientState(GL_TEXTURE_COORD_ARRAY);
        glDisableClientState(GL_NORMAL_ARRAY);
        glDisableClientState(GL_VERTEX_ARRAY);
    }


// ===== ImGui 橫條：置頂工具列（Overlay 懸浮，舊版相容） =====
ImGuiIO& io = ImGui::GetIO();
static bool show_bar = true;
const float BAR_H = 42.0f;

if (show_bar)
{
    // 直接以整個視窗的 (0,0) 為起點，寬度吃滿 io.DisplaySize.x
    ImGui::SetNextWindowPos(ImVec2(0, 0), ImGuiCond_Always);
    ImGui::SetNextWindowSize(ImVec2(io.DisplaySize.x, BAR_H), ImGuiCond_Always);
    ImGui::SetNextWindowBgAlpha(0.85f);  // 半透明

    ImGui::PushStyleVar(ImGuiStyleVar_WindowRounding, 0.0f);
    ImGui::PushStyleVar(ImGuiStyleVar_WindowBorderSize, 0.0f);
    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(8, 6));

    ImGuiWindowFlags flags =
        ImGuiWindowFlags_NoTitleBar |
        ImGuiWindowFlags_NoMove |
        ImGuiWindowFlags_NoResize |
        ImGuiWindowFlags_NoCollapse |
        ImGuiWindowFlags_NoSavedSettings |
        ImGuiWindowFlags_NoScrollbar |
        ImGuiWindowFlags_NoBringToFrontOnFocus |
        ImGuiWindowFlags_NoNavFocus;   // ✨ 沒有 NoDocking

    if (ImGui::Begin(u8"HW1 工具列", &show_bar, flags))
    {
        ImGui::AlignTextToFramePadding();
        ImGui::TextUnformatted(u8"模型："); ImGui::SameLine();
        ImGui::SetNextItemWidth(120);
        ImGui::Combo("##model", &g_CurrentModel, kModelNames, IM_ARRAYSIZE(kModelNames)); ImGui::SameLine();

        if (ImGui::Button(u8"載入")) { ReleaseResources(); SetupScene(kModelPaths[g_CurrentModel]); }
        ImGui::SameLine();
        if (ImGui::Button(u8"釋放")) { ReleaseResources(); }
        ImGui::SameLine();

        VSeparator(BAR_H);

        static int poly = 1; // 0:點, 1:線, 2:面
        ImGui::RadioButton(u8"點", &poly, 0); ImGui::SameLine();
        ImGui::RadioButton(u8"線", &poly, 1); ImGui::SameLine();
        ImGui::RadioButton(u8"面", &poly, 2);

        if (poly == 0) glPolygonMode(GL_FRONT_AND_BACK, GL_POINT);
        else if (poly == 1) glPolygonMode(GL_FRONT_AND_BACK, GL_LINE);
        else glPolygonMode(GL_FRONT_AND_BACK, GL_FILL);

        ImGui::SameLine();
        VSeparator(BAR_H);

        if (mesh)
        {
            ImGui::BeginChild("VT_Block", ImVec2(80, 0), ImGuiChildFlags_None, ImGuiWindowFlags_NoBackground);
            ImGui::PushStyleVar(ImGuiStyleVar_ItemSpacing, ImVec2(0, 0));
            ImGui::SetWindowFontScale(0.8f);
            ImGui::Text("V: %d", mesh->GetVertexCount());
            ImGui::Text("T: %d", mesh->GetTriangleCount());
            ImGui::SetWindowFontScale(1.0f);
            ImGui::PopStyleVar();
            ImGui::EndChild();
            ImGui::SameLine();
        }

        if (ImGui::Button(u8"隱藏")) show_bar = false;
    }
    ImGui::End();
    ImGui::PopStyleVar(3);
}
else
{
    // 小視窗呼回工具列
    ImGui::SetNextWindowPos(ImVec2(10, 10), ImGuiCond_Always);
    ImGui::SetNextWindowBgAlpha(0.35f);
    if (ImGui::Begin(u8"顯示", nullptr,
        ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_AlwaysAutoResize |
        ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoMove))
    {
        if (ImGui::Button(u8"顯示")) show_bar = true;
    }
    ImGui::End();
}



    // ===== 收尾並實際繪製 ImGui 介面 =====
    ImGui::Render();
    ImGui_ImplOpenGL2_RenderDrawData(ImGui::GetDrawData());

    glutSwapBuffers();
}



//============================================================
// 函式：ReshapeCB()
// 角色：GLUT 的視窗大小變更回呼（glutReshapeFunc）
// 功能：在視窗調整大小時重新設定 viewport 或投影矩陣
//============================================================
void ReshapeCB(int w, int h)
{
    // 攝影機與投影的調整會在 HW2 實作
    // Adjust camera and projection here.
    // Implemented in HW2.
    if (h == 0) h = 1;

    glViewport(0, 0, w, h);

    // 告訴 ImGui 目前視窗大小
    if (ImGui::GetCurrentContext()) {
        ImGuiIO& io = ImGui::GetIO();
        io.DisplaySize = ImVec2((float)w, (float)h);
    }
}



//============================================================
// 函式：ProcessSpecialKeysCB()
// 角色：GLUT 的特殊鍵回呼（glutSpecialFunc）
// 功能：處理功能鍵（例如 F1、F2、F3）切換渲染模式
//============================================================
void ProcessSpecialKeysCB(int key, int x, int y)
{
    // 處理特殊鍵輸入，例如 F1/F2/F3
    switch (key) {
    case GLUT_KEY_F1:
        // 點模式：以點顯示頂點（方便檢查頂點位置）
        glPolygonMode(GL_FRONT_AND_BACK, GL_POINT);
        break;
    case GLUT_KEY_F2:
        // 線框模式：顯示三角形邊線（方便檢查拓樸）
        glPolygonMode(GL_FRONT_AND_BACK, GL_LINE);
        break;
    case GLUT_KEY_F3:
        // 實心模式：正常填滿的面（預設顯示）
        glPolygonMode(GL_FRONT_AND_BACK, GL_FILL);
        break;
    default:
        break;
    }
}



//============================================================
// 函式：ProcessKeysCB()
// 角色：GLUT 的一般鍵盤輸入回呼（glutKeyboardFunc）
// 功能：偵測按鍵，例如 ESC 退出程式
//============================================================
void ProcessKeysCB(unsigned char key, int x, int y)
{
    // 處理一般鍵盤輸入（非功能鍵）
    if (key == 27) { // 27 = ASCII for 'ESC'
        // 釋放資源並關閉程式
        ImGuiShutdown();   // 關閉 ImGui
        ReleaseResources();
        exit(0);
    }
    if (key >= '1' && key <= '8') {
        int idx = key - '1';
        if (idx < IM_ARRAYSIZE(kModelPaths)) {
            g_CurrentModel = idx;
            ReleaseResources();
            SetupScene(kModelPaths[g_CurrentModel]);
        }
    }


    else if (key == 'd' || key == 'D') {
        ReleaseResources();
        std::cout << "[D] 模型已釋放記憶體" << std::endl;
    }
}



//============================================================
// 函式：ReleaseResources()
// 功能：釋放所有動態配置的資源
//============================================================
void ReleaseResources()
{
    if (mesh) { delete mesh; mesh = nullptr; }
}



//============================================================
// 函式：SetupRenderState()
// 功能：設定初始渲染狀態，例如清除顏色、面模式
//============================================================
void SetupRenderState()
{
    // 初始為線框模式（可視化三角形）
    glPolygonMode(GL_FRONT_AND_BACK, GL_LINE);

    // 設定背景顏色（天空藍）
    glm::vec4 clearColor = glm::vec4(0.44f, 0.57f, 0.75f, 1.00f);
    glClearColor(
        (GLclampf)(clearColor.r),
        (GLclampf)(clearColor.g),
        (GLclampf)(clearColor.b),
        (GLclampf)(clearColor.a)
    );
}



//============================================================
// 函式：SetupScene()
// 功能：
//   1. 建立 TriangleMesh 並載入指定的 .obj 模型
//   2. 建立 MVP（模型-視圖-投影）矩陣
//   3. 在 CPU 端套用變換（由老師提供的 ApplyTransformCPU）
//   4. 建立並上傳 VBO/IBO
//============================================================
void SetupScene(const std::string& modelPath)
{
    // 建立模型物件並載入資料（可在 LoadFromFile() 內實作 normalize）
    mesh = new TriangleMesh();
    if (!mesh->LoadFromFile(modelPath, /*normalized=*/true))
    {
        std::cerr << "[Error] 無法載入模型: " << modelPath << std::endl;
        delete mesh; mesh = nullptr;
        return;
    }
    

    // ----------- 以下程式請勿修改（老師提供）-----------
    // 建立世界/相機/投影矩陣

    // World（世界變換）
    glm::mat4x4 M(1.0f);

    // Camera（攝影機視角設定）
    glm::vec3 cameraPos = glm::vec3(0.0f, 0.5f, 2.0f);   // 相機位置
    glm::vec3 cameraTarget = glm::vec3(0.0f, 0.0f, 0.0f); // 注視原點
    glm::vec3 cameraUp = glm::vec3(0.0f, 1.0f, 0.0f);     // 世界上方向
    glm::mat4x4 V = glm::lookAt(cameraPos, cameraTarget, cameraUp);

    // Projection（透視投影設定）
    float fov = 40.0f;                                   // 垂直視角
    float aspectRatio = (float)screenWidth / (float)screenHeight; // 寬高比
    float zNear = 0.1f;                                  // 近平面
    float zFar = 100.0f;                                 // 遠平面
    glm::mat4x4 P = glm::perspective(glm::radians(fov), aspectRatio, zNear, zFar);

    // MVP = P * V * M，並以 CPU 端對每個頂點進行變換
    glm::mat4x4 MVP = P * V * M;
    mesh->ApplyTransformCPU(MVP);

    // 建立並上傳頂點與索引緩衝（VBO / IBO）
    mesh->CreateBuffers();
}


void ImGuiInit()
{
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGuiIO& io = ImGui::GetIO(); (void)io;

    ImGui::StyleColorsDark(); // 使用深色主題

    // 字型（避免中文亂碼）
    io.Fonts->AddFontFromFileTTF("C:/Windows/Fonts/msjh.ttc", 18.0f, nullptr,
        io.Fonts->GetGlyphRangesChineseFull());

    ImGui_ImplGLUT_Init();          // 初始化 GLUT 後端
    ImGui_ImplGLUT_InstallFuncs();  // 自動掛載鍵盤、滑鼠回呼
    ImGui_ImplOpenGL2_Init();       // 初始化 OpenGL2 後端
}

void ImGuiShutdown()
{
    ImGui_ImplOpenGL2_Shutdown();
    ImGui_ImplGLUT_Shutdown();
    ImGui::DestroyContext();
}


//============================================================
// 主程式入口點
// 功能：
//   1. 初始化 FreeGLUT 與 GLEW
//   2. 設定視窗屬性
//   3. 載入場景與註冊回呼函式
//   4. 進入主渲染迴圈
//============================================================
int main(int argc, char** argv)
{
    //------------------------------
    // 設定與建立 OpenGL 視窗
    //------------------------------
    glutInit(&argc, argv);
    glutInitDisplayMode(GLUT_DOUBLE | GLUT_RGBA | GLUT_DEPTH); // 雙緩衝 + RGBA 顏色 + 深度測試
    glutInitWindowSize(screenWidth, screenHeight);
    glutInitWindowPosition(100, 100);
    glutCreateWindow("HW1: OBJ Loader");

    //------------------------------
    // 初始化 GLEW（需在建立視窗後呼叫）
    //------------------------------
    GLenum res = glewInit();
    if (res != GLEW_OK) {
        std::cerr << "GLEW initialization error: "
            << glewGetErrorString(res) << std::endl;
        return 1;
    }

    //------------------------------
    // 初始化渲染設定與載入場景
    //------------------------------
    SetupRenderState();
    //SetupScene("TODO: ADD FILE PATH"); // 請自行指定 .obj 檔路徑

    ImGuiInit();

    //先載入預設模型
    SetupScene(kModelPaths[g_CurrentModel]);

    //------------------------------
    // 註冊 GLUT 回呼函式
    //------------------------------
    glutDisplayFunc(RenderSceneCB);      // 畫面重繪
    glutIdleFunc(RenderSceneCB);         // 閒置時重繪
    glutReshapeFunc(ReshapeCB);          // 視窗大小變更
    glutSpecialFunc(ProcessSpecialKeysCB); // 特殊鍵（F1-F3）
    glutKeyboardFunc(ProcessKeysCB);     // 一般鍵盤（ESC 離開）

    //------------------------------
    // 進入主事件/渲染迴圈（不會返回）
    //------------------------------
    glutMainLoop();

    return 0;
}




