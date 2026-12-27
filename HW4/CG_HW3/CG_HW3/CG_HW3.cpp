#include "headers.h"
#include "trianglemesh.h"
#include "camera.h"
#include "shaderprog.h"
#include "light.h"
#include "imagetexture.h"
#include "skybox.h"


// Global variables.
int screenWidth = 600;
int screenHeight = 600;
// Mouse control


float scaleFactor = 1.0f;


bool isLeftMouseDown = false;
int lastMouseX = 0;
int lastMouseY = 0;

float curObjRotationX = 0.0f;
float curObjRotationY = 30.0f;

int currentLightMode = 3; // 0:Directional, 1:Point, 2:Spot, 3:All (預設全開)
int menuId = 0;
std::string gSkyboxPath = "textures/photostudio_02_2k.png"; // 預設
// Triangle mesh.
TriangleMesh* mesh = nullptr;
// Lights.
DirectionalLight* dirLight = nullptr;
PointLight* pointLight = nullptr;
SpotLight* spotLight = nullptr;
glm::vec3 dirLightDirection = glm::vec3(0.0f, 0.0f, -1.0f);
glm::vec3 dirLightRadiance = glm::vec3(0.6f, 0.6f, 0.6f);
glm::vec3 pointLightPosition = glm::vec3(0.8f, 0.0f, 0.8f);
glm::vec3 pointLightIntensity = glm::vec3(0.5f, 0.1f, 0.1f);
glm::vec3 spotLightPosition = glm::vec3(0.0f, 1.0f, 0.0f);
glm::vec3 spotLightDirection = glm::vec3(0.0f, -1.0f, 0.0f);
glm::vec3 spotLightIntensity = glm::vec3(0.25f, 0.25f, 0.1f);
float spotLightCutoffStartInDegree = 30.0f;
float spotLightTotalWidthInDegree = 45.0f;
glm::vec3 ambientLight = glm::vec3(0.2f, 0.2f, 0.2f);
// Camera.
Camera* camera = nullptr;
glm::vec3 cameraPos = glm::vec3(0.0f, 1.0f, 5.0f);
glm::vec3 cameraTarget = glm::vec3(0.0f, 0.0f, 0.0f);
glm::vec3 cameraUp = glm::vec3(0.0f, 1.0f, 0.0f);
float fovy = 30.0f;
float zNear = 0.1f;
float zFar = 1000.0f;
// Shader.
FillColorShaderProg* fillColorShader = nullptr;
PhongShadingDemoShaderProg* phongShadingShader = nullptr;
SkyboxShaderProg* skyboxShader = nullptr;
// UI.
const float lightMoveSpeed = 0.2f;
// Skybox.
Skybox* skybox = nullptr;


// SceneObject.
struct SceneObject {
    TriangleMesh* mesh;
    glm::vec3 position;  // 每個物件的位置
    glm::vec3 rotation;  // 每個物件的旋轉 (x, y, z)
    float scale;         // 每個物件的縮放

    SceneObject() {
        mesh = nullptr;
        position = glm::vec3(0.0f);
        rotation = glm::vec3(0.0f, 30.0f, 0.0f); // 預設一點旋轉
        scale = 1.0f;
    }
};
SceneObject sceneObj;

// ScenePointLight (for visualization of a point light).
struct ScenePointLight
{
    ScenePointLight() {
        light = nullptr;
        worldMatrix = glm::mat4x4(1.0f);
        visColor = glm::vec3(1.0f, 1.0f, 1.0f);
    }
    PointLight* light;
    glm::mat4x4 worldMatrix;
    glm::vec3 visColor;
};
ScenePointLight pointLightObj;
ScenePointLight spotLightObj;


// 用 vector 存多個物件，並記錄現在選到誰
std::vector<SceneObject> sceneObjects;
int selectedObjIdx = -1;

// Function prototypes.
void ReleaseResources();
// Callback functions.
void RenderSceneCB();
void ReshapeCB(int, int);
void ProcessSpecialKeysCB(int, int, int);
void ProcessKeysCB(unsigned char, int, int);
void SetupRenderState();
void LoadObjects(const std::string&);
void CreateCamera();
void CreateSkybox(const std::string);
void CreateShaderLib();
void MenuCB(int value);
void SetupMenu();



void ReleaseResources()
{
    // Delete scene objects and lights.
    if (mesh != nullptr) {
        delete mesh;
        mesh = nullptr;
    }
    if (pointLight != nullptr) {
        delete pointLight;
        pointLight = nullptr;
    }
    if (dirLight != nullptr) {
        delete dirLight;
        dirLight = nullptr;
    }
    if (spotLight != nullptr) {
        delete spotLight;
        spotLight = nullptr;
    }
    // Delete camera.
    if (camera != nullptr) {
        delete camera;
        camera = nullptr;
    }
    // Delete shaders.
    if (fillColorShader != nullptr) {
        delete fillColorShader;
        fillColorShader = nullptr;
    }
    if (phongShadingShader != nullptr) {
        delete phongShadingShader;
        phongShadingShader = nullptr;
    }
    if (skyboxShader != nullptr) {
        delete skyboxShader;
        skyboxShader = nullptr;
    }
    if (skybox != nullptr) {
        delete skybox;
        skybox = nullptr;
    }
}

//static float curObjRotationY = 30.0f;
const float rotStep = 0.002f;
void RenderSceneCB()
{
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

    // ===================== Skybox =====================
    if (skybox != nullptr) {
        static float skyRotY = 0.0f;
        skyRotY += rotStep;
        skyboxShader->Bind();
        glUniform1f(skyboxShader->GetLocSkyRotY(), skyRotY);
        skybox->Render(camera, skyboxShader);
        skyboxShader->UnBind();
    }

    // ===================== 多模型繪製 =====================
    for (int i = 0; i < (int)sceneObjects.size(); ++i) {
        SceneObject& obj = sceneObjects[i];
        TriangleMesh* pMesh = obj.mesh;
        if (pMesh == nullptr) continue;

        glm::mat4 T = glm::translate(glm::mat4(1.0f), obj.position);

        glm::mat4 Ry = glm::rotate(glm::mat4(1.0f), glm::radians(obj.rotation.y), glm::vec3(0, 1, 0));
        glm::mat4 Rx = glm::rotate(glm::mat4(1.0f), glm::radians(obj.rotation.x), glm::vec3(1, 0, 0));

        glm::mat4 S = glm::scale(glm::mat4(1.0f), glm::vec3(1.5f * obj.scale));

        glm::mat4 M = T * Ry * Rx * S;

        glm::mat4 V = camera->GetViewMatrix();
        glm::mat4 P = camera->GetProjMatrix();
        glm::mat4 MVP = P * V * M;
        glm::mat4 normalMatrix = glm::transpose(glm::inverse(M));

        // ===================== Phong Shader =====================
        phongShadingShader->Bind();

        glUniform3fv(phongShadingShader->GetLocBboxCenter(), 1, glm::value_ptr(pMesh->GetBoundingBoxCenter()));
        glUniform3fv(phongShadingShader->GetLocBboxExtent(), 1, glm::value_ptr(pMesh->GetBoundingBoxExtent()));

        // 矩陣傳入
        glUniformMatrix4fv(phongShadingShader->GetLocMVP(), 1, GL_FALSE, glm::value_ptr(MVP));
        glUniformMatrix4fv(phongShadingShader->GetLocM(), 1, GL_FALSE, glm::value_ptr(M));
        glUniformMatrix4fv(phongShadingShader->GetLocNM(), 1, GL_FALSE, glm::value_ptr(normalMatrix));
        glUniformMatrix4fv(phongShadingShader->GetLocViewMatrix(), 1, GL_FALSE, glm::value_ptr(V));

        // 相機與環境光
        glUniform3fv(phongShadingShader->GetLocCameraPos(), 1, glm::value_ptr(cameraPos));
        glUniform3fv(phongShadingShader->GetLocAmbientLight(), 1, glm::value_ptr(ambientLight));

        // ===================== 光照開關邏輯 =====================
        glm::vec3 sendDirRadiance(0.0f);
        glm::vec3 sendPointIntensity(0.0f);
        glm::vec3 sendSpotIntensity(0.0f);

        if (currentLightMode == 0 || currentLightMode == 3) sendDirRadiance = dirLightRadiance;
        if ((currentLightMode == 1 || currentLightMode == 3) && pointLight) sendPointIntensity = pointLight->GetIntensity();
        if ((currentLightMode == 2 || currentLightMode == 3) && spotLight) sendSpotIntensity = spotLight->GetIntensity();

        // 傳入光源 Uniform
        glUniform3fv(phongShadingShader->GetLocDirLightDir(), 1, glm::value_ptr(dirLightDirection));
        glUniform3fv(phongShadingShader->GetLocDirLightRadiance(), 1, glm::value_ptr(sendDirRadiance));

        if (pointLight) {
            glUniform3fv(phongShadingShader->GetLocPointLightPos(), 1, glm::value_ptr(pointLight->GetPosition()));
            glUniform3fv(phongShadingShader->GetLocPointLightIntensity(), 1, glm::value_ptr(sendPointIntensity));
        }

        if (spotLight) {
            glUniform3fv(phongShadingShader->GetLocSpotLightPos(), 1, glm::value_ptr(spotLight->GetPosition()));
            glUniform3fv(phongShadingShader->GetLocSpotLightDir(), 1, glm::value_ptr(spotLightDirection));
            glUniform3fv(phongShadingShader->GetLocSpotLightIntensity(), 1, glm::value_ptr(sendSpotIntensity));
            glUniform1f(phongShadingShader->GetLocSpotLightCosFalloff(), cos(glm::radians(spotLightCutoffStartInDegree)));
            glUniform1f(phongShadingShader->GetLocSpotLightCosTotal(), cos(glm::radians(spotLightCutoffStartInDegree + spotLightTotalWidthInDegree)));
        }

        pMesh->Draw(phongShadingShader);
        phongShadingShader->UnBind();
    }

    // ===================== 光源可視化  =====================
    if (pointLightObj.light) {
        glm::mat4 M = glm::translate(glm::mat4(1.0f), pointLightObj.light->GetPosition());
        glm::mat4 MVP = camera->GetProjMatrix() * camera->GetViewMatrix() * M;
        fillColorShader->Bind();
        glUniformMatrix4fv(fillColorShader->GetLocMVP(), 1, GL_FALSE, glm::value_ptr(MVP));
        glUniform3fv(fillColorShader->GetLocFillColor(), 1, glm::value_ptr(pointLightObj.visColor));
        pointLightObj.light->Draw();
        fillColorShader->UnBind();
    }

    if (spotLightObj.light) {
        glm::mat4 M = glm::translate(glm::mat4(1.0f), spotLightObj.light->GetPosition());
        glm::mat4 MVP = camera->GetProjMatrix() * camera->GetViewMatrix() * M;
        fillColorShader->Bind();
        glUniformMatrix4fv(fillColorShader->GetLocMVP(), 1, GL_FALSE, glm::value_ptr(MVP));
        glUniform3fv(fillColorShader->GetLocFillColor(), 1, glm::value_ptr(spotLightObj.visColor));
        spotLightObj.light->Draw();
        fillColorShader->UnBind();
    }

    glutSwapBuffers();
}

void ReshapeCB(int w, int h)
{
    // Update viewport.
    screenWidth = w;
    screenHeight = h;
    glViewport(0, 0, screenWidth, screenHeight);
    // Adjust camera and projection.
    float aspectRatio = (float)screenWidth / (float)screenHeight;
    camera->UpdateProjection(fovy, aspectRatio, zNear, zFar);
}

void ProcessSpecialKeysCB(int key, int x, int y)
{
    // Handle special (functional) keyboard inputs such as F1, spacebar, page up, etc. 
    switch (key) {
        // Rendering mode.
    case GLUT_KEY_F1:
        // Render with point mode.
        glPolygonMode(GL_FRONT_AND_BACK, GL_POINT);
        break;
    case GLUT_KEY_F2:
        // Render with line mode.
        glPolygonMode(GL_FRONT_AND_BACK, GL_LINE);
        break;
    case GLUT_KEY_F3:
        // Render with fill mode.
        glPolygonMode(GL_FRONT_AND_BACK, GL_FILL);
        break;

        // Light control.
    case GLUT_KEY_LEFT:
        if (pointLight != nullptr)
            pointLight->MoveLeft(lightMoveSpeed);
        break;
    case GLUT_KEY_RIGHT:
        if (pointLight != nullptr)
            pointLight->MoveRight(lightMoveSpeed);
        break;
    case GLUT_KEY_UP:
        if (pointLight != nullptr)
            pointLight->MoveUp(lightMoveSpeed);
        break;
    case GLUT_KEY_DOWN:
        if (pointLight != nullptr)
            pointLight->MoveDown(lightMoveSpeed);
        break;
    default:
        break;
    }
}

void ProcessKeysCB(unsigned char key, int x, int y)
{
    // 1. ESC 離開 (ASCII 27)
    if (key == 27) {
        ReleaseResources();
        exit(0);
    }

    // 2. TAB 鍵切換選中物件 (ASCII 9)
    if (key == 9) {
        if (!sceneObjects.empty()) {
            selectedObjIdx = (selectedObjIdx + 1) % sceneObjects.size();
        }
    }

    // 3. 光照模式切換 (0-3)
    if (key == '0') currentLightMode = 0;
    if (key == '1') currentLightMode = 1;
    if (key == '2') currentLightMode = 2;
    if (key == '3') currentLightMode = 3;

    // 4. 選中模型的控制
    if (selectedObjIdx != -1 && selectedObjIdx < (int)sceneObjects.size()) {
        SceneObject& target = sceneObjects[selectedObjIdx];
        float moveStep = 0.1f;  // 移動
        float rotStep = 2.0f;   // 旋轉（度）

        // --- IJKL/UO 移動位置 ---
        if (key == 'i' || key == 'I') target.position.y += moveStep;
        if (key == 'k' || key == 'K') target.position.y -= moveStep;
        if (key == 'j' || key == 'J') target.position.x -= moveStep;
        if (key == 'l' || key == 'L') target.position.x += moveStep;
        if (key == 'u' || key == 'U') target.position.z -= moveStep;
        if (key == 'o' || key == 'O') target.position.z += moveStep;

        // --- 4568 旋轉模型  ---
        if (key == '8') target.rotation.x -= rotStep; // 往上仰
        if (key == '5') target.rotation.x += rotStep; // 往下俯
        if (key == '4') target.rotation.y -= rotStep; // 往左轉
        if (key == '6') target.rotation.y += rotStep; // 往右轉

        // --- Q：狀態回正 ---
        if (key == 'q' || key == 'Q') {
            target.rotation = glm::vec3(0.0f, 0.0f, 0.0f);
            target.scale = 1.0f;
        }
    }

    // 5. 聚光燈 (Spot Light) 移動 (a/s/w/d)
    if (spotLight != nullptr) {
        if (key == 'a' || key == 'A') spotLight->MoveLeft(lightMoveSpeed);
        if (key == 'd' || key == 'D') spotLight->MoveRight(lightMoveSpeed);
        if (key == 'w' || key == 'W') spotLight->MoveUp(lightMoveSpeed);
        if (key == 's' || key == 'S') spotLight->MoveDown(lightMoveSpeed);
    }

    if ((key == 'x' || key == 'X') && selectedObjIdx != -1) {

        SceneObject& target = sceneObjects[selectedObjIdx];

        if (target.mesh != nullptr) {
            delete target.mesh;
            target.mesh = nullptr;
        }

        sceneObjects.erase(sceneObjects.begin() + selectedObjIdx);

        if (sceneObjects.empty()) {
            selectedObjIdx = -1;
        }
        else {
            selectedObjIdx = std::max(0, selectedObjIdx - 1);
        }

        SetupMenu();
        glutPostRedisplay();
    }
    glutPostRedisplay();
}

void SetupRenderState()
{
    glEnable(GL_DEPTH_TEST);

    glm::vec4 clearColor = glm::vec4(0.44f, 0.57f, 0.75f, 1.00f);
    glClearColor(
        (GLclampf)(clearColor.r),
        (GLclampf)(clearColor.g),
        (GLclampf)(clearColor.b),
        (GLclampf)(clearColor.a)
    );
}

void LoadObjects(const std::string& modelPath)
{
    TriangleMesh* newMesh = new TriangleMesh();

    if (!newMesh->LoadFromFile(modelPath, true)) {
        delete newMesh;
        return;
    }

    newMesh->CreateBuffers();
    newMesh->ShowInfo();

    SceneObject newObj;
    newObj.mesh = newMesh;

    newObj.position = glm::vec3(0.0f, 0.0f, 0.0f);

    newObj.rotation = glm::vec3(0.0f, 30.0f, 0.0f);
    newObj.scale = 1.0f;

    sceneObjects.push_back(newObj);

    selectedObjIdx = (int)sceneObjects.size() - 1;

    SetupMenu();

}

void CreateLights()
{
    // Create a directional light.
    dirLight = new DirectionalLight(dirLightDirection, dirLightRadiance);
    // Create a point light.
    pointLight = new PointLight(pointLightPosition, pointLightIntensity);
    pointLightObj.light = pointLight;
    pointLightObj.visColor = glm::normalize((pointLightObj.light)->GetIntensity());
    // Create a spot light.
    spotLight = new SpotLight(spotLightPosition, spotLightIntensity, spotLightDirection,
        spotLightCutoffStartInDegree, spotLightTotalWidthInDegree);
    spotLightObj.light = spotLight;
    spotLightObj.visColor = glm::normalize((spotLightObj.light)->GetIntensity());
}

void CreateCamera()
{
    // Create a camera and update view and proj matrices.
    camera = new Camera((float)screenWidth / (float)screenHeight);
    camera->UpdateView(cameraPos, cameraTarget, cameraUp);
    float aspectRatio = (float)screenWidth / (float)screenHeight;
    camera->UpdateProjection(fovy, aspectRatio, zNear, zFar);
}

void CreateSkybox(const std::string texFilePath)
{
    // -------------------------------------------------------
    // Note: you can change the code below if you want to change
    //       the skybox texture dynamically.
    // -------------------------------------------------------

    const int numSlices = 36;
    const int numStacks = 18;
    const float radius = 50.0f;
    skybox = new Skybox(texFilePath, numSlices, numStacks, radius);
}

void ReloadSkybox(const std::string& texFilePath)
{
    gSkyboxPath = texFilePath;

    if (skybox != nullptr) {
        delete skybox;
        skybox = nullptr;
    }
    CreateSkybox(gSkyboxPath);
}

void DisableSkybox()
{
    if (skybox != nullptr) {
        delete skybox;
        skybox = nullptr;
    }
}

void CreateShaderLib()
{
    fillColorShader = new FillColorShaderProg();
    if (!fillColorShader->LoadFromFiles("shaders/fixed_color.vs", "shaders/fixed_color.fs"))
        exit(1);

    phongShadingShader = new PhongShadingDemoShaderProg();
    if (!phongShadingShader->LoadFromFiles("shaders/phong_shading_demo.vs", "shaders/phong_shading_demo.fs"))
        exit(1);

    skyboxShader = new SkyboxShaderProg();
    if (!skyboxShader->LoadFromFiles("shaders/skybox.vs", "shaders/skybox.fs"))
        exit(1);
}

void MouseButtonCB(int button, int state, int x, int y)
{
    if (button == GLUT_LEFT_BUTTON) {
        if (state == GLUT_DOWN) {
            isLeftMouseDown = true;
            lastMouseX = x;
            lastMouseY = y;
        }
        else {
            isLeftMouseDown = false;
        }
    }
}

void MouseMotionCB(int x, int y)
{
    if (!isLeftMouseDown || selectedObjIdx == -1) return; // 如果沒選中物件，就不處理

    int dx = x - lastMouseX;
    int dy = y - lastMouseY;
    const float sensitivity = 0.3f;

    sceneObjects[selectedObjIdx].rotation.y += dx * sensitivity;
    sceneObjects[selectedObjIdx].rotation.x += dy * sensitivity;

    lastMouseX = x;
    lastMouseY = y;
    glutPostRedisplay();
}

void MouseWheelCB(int wheel, int direction, int x, int y)
{
    if (selectedObjIdx == -1) return;

    if (direction > 0)
        sceneObjects[selectedObjIdx].scale *= 1.1f;
    else
        sceneObjects[selectedObjIdx].scale *= 0.9f;

    sceneObjects[selectedObjIdx].scale = glm::clamp(sceneObjects[selectedObjIdx].scale, 0.05f, 10.0f);

    glutPostRedisplay();
}

void MenuCB(int value)
{
    // --- 處理選取物件 (400 ~ 499) ---
    if (value >= 400 && value < 500) {
        int targetIdx = value - 400;
        if (targetIdx < (int)sceneObjects.size()) {
            selectedObjIdx = targetIdx;
        }
        glutPostRedisplay();
        return;
    }

    switch (value)
    {
        // ================= FinalTest (100~199) =================
    case 101: LoadObjects("../TestModels_HW3/FinalTest/Ferrari/Ferrari.obj"); break;
    case 102: LoadObjects("../TestModels_HW3/FinalTest/Forklift/Forklift.obj"); break;
    case 103: LoadObjects("../TestModels_HW3/FinalTest/Gengar/Gengar.obj"); break;
    case 104: LoadObjects("../TestModels_HW3/FinalTest/Ivysaur/Ivysaur.obj"); break;
    case 105: LoadObjects("../TestModels_HW3/FinalTest/Koffing/Koffing.obj"); break;
    case 106: LoadObjects("../TestModels_HW3/FinalTest/MagikarpF/MagikarpF.obj"); break;
    case 107: LoadObjects("../TestModels_HW3/FinalTest/Rose/Rose.obj"); break;
    case 108: LoadObjects("../TestModels_HW3/FinalTest/Slowbro/Slowbro.obj"); break;
    case 109: LoadObjects("../TestModels_HW3/FinalTest/TexCube/TexCube.obj"); break;

        // ================= LightingTest (200~299) =================
    case 201: LoadObjects("../TestModels_HW3/LightingTest/Bunny/Bunny.obj"); break;
    case 202: LoadObjects("../TestModels_HW3/LightingTest/ColorCube/ColorCube.obj"); break;
    case 203: LoadObjects("../TestModels_HW3/LightingTest/Forklift/Forklift.obj"); break;
    case 204: LoadObjects("../TestModels_HW3/LightingTest/Gengar/Gengar.obj"); break;
    case 205: LoadObjects("../TestModels_HW3/LightingTest/Koffing/Koffing.obj"); break;
    case 206: LoadObjects("../TestModels_HW3/LightingTest/Pillows/Pillows.obj"); break;
    case 207: LoadObjects("../TestModels_HW3/LightingTest/Rose/Rose.obj"); break;
    case 208: LoadObjects("../TestModels_HW3/LightingTest/Soccer/Soccer.obj"); break;

        // ================= Textures (Skybox) (300~399) =================
    case 300: DisableSkybox(); break;
    case 301: ReloadSkybox("textures/photostudio_02_2k.png"); break;
    case 302: ReloadSkybox("textures/sunflowers_2k.png"); break;
    case 303: ReloadSkybox("textures/veranda_2k.png"); break;

        // ================= Exit =================
    case 999:
        ReleaseResources();
        exit(0);
        break;

    default:
        break;
    }

    if (value < 300 && selectedObjIdx != -1) {
        sceneObjects[selectedObjIdx].rotation = glm::vec3(0.0f, 30.0f, 0.0f);
        sceneObjects[selectedObjIdx].scale = 1.0f;
    }

    glutPostRedisplay();
}

void SetupMenu()
{
    // 1. 刪除舊的選單
    if (menuId != 0) {
        glutDestroyMenu(menuId);
    }

    // 2. 建立載入模型的子選單
    int finalTestMenu = glutCreateMenu(MenuCB);
    glutAddMenuEntry("Ferrari", 101);
    glutAddMenuEntry("Forklift", 102);
    glutAddMenuEntry("Gengar", 103);
    glutAddMenuEntry("Ivysaur", 104);
    glutAddMenuEntry("Koffing", 105);
    glutAddMenuEntry("MagikarpF", 106);
    glutAddMenuEntry("Rose", 107);
    glutAddMenuEntry("Slowbro", 108);
    glutAddMenuEntry("TexCube", 109);

    int lightingTestMenu = glutCreateMenu(MenuCB);
    glutAddMenuEntry("Bunny", 201);
    glutAddMenuEntry("ColorCube", 202);
    glutAddMenuEntry("Forklift", 203);
    glutAddMenuEntry("Gengar", 204);
    glutAddMenuEntry("Koffing", 205);
    glutAddMenuEntry("Pillows", 206);
    glutAddMenuEntry("Rose", 207);
    glutAddMenuEntry("Soccer", 208);

    // 3. 建立選取模型的子選單
    int selectMenu = glutCreateMenu(MenuCB);
    if (sceneObjects.empty()) {
        glutAddMenuEntry("not", 0);
    }
    else {
        for (int i = 0; i < (int)sceneObjects.size(); ++i) {
            std::string label = "sel " + std::to_string(i);
            glutAddMenuEntry(label.c_str(), 400 + i);
        }
    }

    // 4. 建立Skybox選單
    int texturesMenu = glutCreateMenu(MenuCB);
    glutAddMenuEntry("No Skybox", 300);
    glutAddMenuEntry("photostudio_02_2k", 301);
    glutAddMenuEntry("sunflowers_2k", 302);
    glutAddMenuEntry("veranda_2k", 303);

    // 5. 把所有子選單組裝進主選單
    menuId = glutCreateMenu(MenuCB);
    glutAddSubMenu("FinalTest", finalTestMenu);
    glutAddSubMenu("LightingTest", lightingTestMenu);
    glutAddSubMenu("===select===", selectMenu);
    glutAddSubMenu("Textures", texturesMenu);
    glutAddMenuEntry("---------", 0);
    glutAddMenuEntry("Exit", 999);

    glutAttachMenu(GLUT_RIGHT_BUTTON);
}

int selectSubMenuId = -1; // 用來存選取子選單的 ID

void UpdateSelectMenu()
{
    if (selectSubMenuId != -1) {
        glutSetMenu(menuId);
        SetupMenu();
    }
}

int main(int argc, char** argv)
{
    // Setting window properties.
    glutInit(&argc, argv);
    glutSetOption(GLUT_MULTISAMPLE, 4);
    glutInitDisplayMode(GLUT_DOUBLE | GLUT_RGBA | GLUT_DEPTH | GLUT_MULTISAMPLE);
    glutInitWindowSize(screenWidth, screenHeight);
    glutInitWindowPosition(100, 100);
    glutCreateWindow("Lighting and Texturing");

    // Initialize GLEW.
    // Must be done after glut is initialized!
    GLenum res = glewInit();
    if (res != GLEW_OK) {
        std::cerr << "GLEW initialization error: "
            << glewGetErrorString(res) << std::endl;
        return 1;
    }

    // Initialization.
    SetupRenderState();
    LoadObjects("../TestModels_HW3/FinalTest/SkirkV4/skirk.obj");
    LoadObjects("../TestModels_HW3/FinalTest/Stormterror/Stormterror.obj");

    LoadObjects("../TestModels_HW3/00/girl/columbina_rigged_free.obj");
    LoadObjects("../TestModels_HW3/00/bow/amos_bow_-_genshin_impact.obj");
    LoadObjects("../TestModels_HW3/00/fu/fu_hua_honkai_impact.obj");
    LoadObjects("../TestModels_HW3/00/homa/staff_of_homa_-_genshin_impact.obj");
    LoadObjects("../TestModels_HW3/00/lilu/bronya_5_honkai_impact.obj");
    LoadObjects("../TestModels_HW3/00/raidn/raiden_mei_3_honkai_impact.obj");
    LoadObjects("../TestModels_HW3/00/sword/mist_splitter_-_genshin_impact.obj");
    LoadObjects("../TestModels_HW3/00/sword2/kagotsurube_isshin_-_genshin_impact.obj");
    LoadObjects("../TestModels_HW3/00/void/herrscher_of_the_void.obj");
    //LoadObjects("../TestModels_HW3/FinalTest/Ivysaur/Ivysaur.obj");
    CreateLights();
    CreateCamera();
    CreateSkybox("textures/123.jpg");
    CreateShaderLib();
    SetupMenu();


    // Register callback functions.
    glutDisplayFunc(RenderSceneCB);
    glutIdleFunc(RenderSceneCB);
    glutReshapeFunc(ReshapeCB);
    glutSpecialFunc(ProcessSpecialKeysCB);
    glutKeyboardFunc(ProcessKeysCB);
    glutMouseFunc(MouseButtonCB);
    glutMotionFunc(MouseMotionCB);
    glutMouseWheelFunc(MouseWheelCB);



    // Start rendering loop.
    glutMainLoop();

    return 0;
}
