#include "headers.h"
#include "trianglemesh.h"
#include "camera.h"
#include "shaderprog.h"

#include <direct.h>



// Global variables.
int screenWidth = 600;
int screenHeight = 600;
// Triangle mesh.
TriangleMesh* mesh = nullptr;
// Camera.
Camera* camera = nullptr;
glm::vec3 cameraPos = glm::vec3(0.0f, 1.0f, 5.0f);
glm::vec3 cameraTarget = glm::vec3(0.0f, 0.0f, 0.0f);
glm::vec3 cameraUp = glm::vec3(0.0f, 1.0f, 0.0f);
float fovy = 30.0f;
float zNear = 0.1f;
float zFar = 1000.0f;

float rotY = 0.0f;   // 左右
float rotX = 0.0f;   // 上下
float scaleFactor = 1.0f;   // 滑鼠滾輪縮放倍率
bool isDragging = false;
int lastMouseX = 0;
int lastMouseY = 0;


// Shaders.
VisMaterialShaderProg* visMtlShader = nullptr;

// 菜單 ID
int menuId;

// SceneObject.
struct SceneObject
{
    SceneObject() {
        mesh = nullptr;
        worldMatrix = glm::mat4x4(1.0f);
    }
    TriangleMesh* mesh;
    glm::mat4x4 worldMatrix;
};
SceneObject sceneObj;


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
void CreateShaderLib();
void MouseWheelCB(int, int, int, int);
void MouseCB(int, int, int, int);
void MotionCB(int, int);
void MenuCB(int value);
void SetupMenu();



void ReleaseResources()
{
    // Delete scene objects and lights.
    if (mesh != nullptr) {
        delete mesh;
        mesh = nullptr;
    }
    // Delete camera.
    if (camera != nullptr) {
        delete camera;
        camera = nullptr;
    }
    // Delete shaders.
    if (visMtlShader != nullptr) {
        delete visMtlShader;
        visMtlShader = nullptr;
    }
}

void RenderSceneCB()
{
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

    if (sceneObj.mesh != nullptr)
    {
        // ====== 1. 建 MVP ======
        glm::mat4 S = glm::scale(glm::mat4(1.0f), glm::vec3(1.5f * scaleFactor));


        glm::mat4 R_y = glm::rotate(glm::mat4(1.0f),
            glm::radians(rotY),
            glm::vec3(0, 1, 0));  // 左右旋轉

        glm::mat4 R_x = glm::rotate(glm::mat4(1.0f),
            glm::radians(rotX),
            glm::vec3(1, 0, 0));  // 上下旋轉

        sceneObj.worldMatrix = R_y * R_x * S;   // 先旋轉，再縮放


        glm::mat4x4 MVP =
            camera->GetProjMatrix() *
            camera->GetViewMatrix() *
            sceneObj.worldMatrix;

        // ====== 2. 啟動 shader ======
        glUseProgram(visMtlShader->GetProgramId());


        // === 設定 MVP ===
        glUniformMatrix4fv(
            visMtlShader->GetLocMVP(),
            1, GL_FALSE,
            glm::value_ptr(MVP)
        );
        // ====== 3. 綁定 VBO ======
        TriangleMesh* m = sceneObj.mesh;
        glBindBuffer(GL_ARRAY_BUFFER, m->GetVBO());

        // layout:
        // location 0: position
        // location 1: normal
        // location 2: texcoord

        glEnableVertexAttribArray(0);
        glVertexAttribPointer(
            0, 3, GL_FLOAT, GL_FALSE,
            TriangleMesh::Stride(),
            (const void*)TriangleMesh::PositionOffsetBytes()
        );

        glEnableVertexAttribArray(1);
        glVertexAttribPointer(
            1, 3, GL_FLOAT, GL_FALSE,
            TriangleMesh::Stride(),
            (const void*)TriangleMesh::NormalOffsetBytes()
        );

        glEnableVertexAttribArray(2);
        glVertexAttribPointer(
            2, 2, GL_FLOAT, GL_FALSE,
            TriangleMesh::Stride(),
            (const void*)TriangleMesh::TexcoordOffsetBytes()
        );

        // ====== 4. 逐個 SubMesh 畫出來 ======
        const auto& sms = m->GetSubMeshes();
        for (const auto& sm : sms)
        {
            // 材質 Kd（如果沒材質，就給灰色）
            glm::vec3 kd = sm.material ?
                sm.material->GetKd() :
                glm::vec3(0.7f, 0.7f, 0.7f);

            // === 設定材質 Kd ===
            glUniform3fv(
                visMtlShader->GetLocKd(),
                1,
                glm::value_ptr(kd)
            );

            // 綁 IBO
            glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, sm.iboId);

            glDrawElements(
                GL_TRIANGLES,
                (GLsizei)sm.vertexIndices.size(),
                GL_UNSIGNED_INT,
                (const void*)0
            );
        }

        // ====== 5. 清除綁定 ======
        glBindBuffer(GL_ARRAY_BUFFER, 0);
        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, 0);
        glUseProgram(0);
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

    default:
        break;
    }
}

void ProcessKeysCB(unsigned char key, int x, int y)
{
    if (key == 27) { // ESC
        ReleaseResources();
        exit(0);
    }

    switch (key)
    {
    case 'a': // 左轉
        rotY -= 5.0f;
        break;
    case 'd': // 右轉
        rotY += 5.0f;
        break;
    case 'w': // 上仰
        rotX -= 5.0f;
        break;
    case 's': // 下俯
        rotX += 5.0f;
        break;

    case 'q': // 回正與重置大小
    case 'Q':
        rotX = 0.0f;
        rotY = 0.0f;
        scaleFactor = 1.0f;
        break;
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
    mesh = new TriangleMesh();

    if (!mesh->LoadFromFile(modelPath, true)) {
        std::cerr << "[ERROR] LoadFromFile failed: " << modelPath << std::endl;
        return;
    }

    mesh->CreateBuffers();

    mesh->ShowInfo();
    sceneObj.mesh = mesh;
}

void CreateCamera()
{
    // Create a camera and update view and proj matrices.
    camera = new Camera((float)screenWidth / (float)screenHeight);
    camera->UpdateView(cameraPos, cameraTarget, cameraUp);
    float aspectRatio = (float)screenWidth / (float)screenHeight;
    camera->UpdateProjection(fovy, aspectRatio, zNear, zFar);
}

void CreateShaderLib()
{
    visMtlShader = new VisMaterialShaderProg();
    if (!visMtlShader->LoadFromFiles("shaders/vis_material.vs", "shaders/vis_material.fs"))
        exit(1);
}

void MouseWheelCB(int wheel, int direction, int x, int y)
{
    if (direction > 0)
        scaleFactor *= 1.1f;   // 放大
    else
        scaleFactor *= 0.9f;   // 縮小

    if (scaleFactor < 0.05f)
        scaleFactor = 0.05f;   // 不要縮到消失

    glutPostRedisplay();
}

void MouseCB(int button, int state, int x, int y)
{
    if (button == GLUT_LEFT_BUTTON)
    {
        if (state == GLUT_DOWN)
        {
            isDragging = true;
            lastMouseX = x;
            lastMouseY = y;
        }
        else if (state == GLUT_UP)
        {
            isDragging = false;
        }
    }
}

void MotionCB(int x, int y)
{
    if (isDragging)
    {
        int dx = x - lastMouseX;   // 左右移動量
        int dy = y - lastMouseY;   // 上下移動量

        rotY += dx * 0.5f;         // 左右旋轉
        rotX += dy * 0.5f;         // 上下旋轉

        lastMouseX = x;
        lastMouseY = y;

        glutPostRedisplay();
    }
}

void MenuCB(int value)
{
    if (mesh != nullptr) {
        delete mesh;
        mesh = nullptr;
    }
    sceneObj.mesh = nullptr;

    // 根據選單項目的 value 參數執行動作
    switch (value)
    {
    case 1:
        LoadObjects("../TestModels_HW2/Ivysaur/Ivysaur.obj");
        break;
    case 2:
        LoadObjects("../TestModels_HW2/ColorCube/ColorCube.obj");
        break;
    case 3:
        LoadObjects("../TestModels_HW2/Forklift/Forklift.obj");
        break;
    case 4:
        LoadObjects("../TestModels_HW2/Pillows/Pillows.obj");
        break;
    case 5:
        LoadObjects("../TestModels_HW2/Rose/Rose.obj");
        break;
    case 6:
        LoadObjects("../TestModels_HW2/Slowbro/Slowbro.obj");
        break;
    case 7:
        LoadObjects("../TestModels_HW2/Soccer/Soccer.obj");
        break;

    case 99: // 退出選項
        ReleaseResources();
        exit(0);
        break;

    default:
        // Case 0 
        return;
    }

    // 重置旋轉角度
    rotX = 0.0f;
    rotY = 0.0f;
    // 重置縮放比例
    scaleFactor = 1.0f;
    // ===========================================
    glutPostRedisplay();
}

void SetupMenu()
{
    menuId = glutCreateMenu(MenuCB);

    glutAddMenuEntry("Ivysaur", 1);
    glutAddMenuEntry("ColorCube", 2);
    glutAddMenuEntry("Forklift", 3);
    glutAddMenuEntry("Pillows", 4);
    glutAddMenuEntry("Rose", 5);
    glutAddMenuEntry("Slowbro", 6);
    glutAddMenuEntry("Soccer", 7);

    glutAddMenuEntry("---------", 0);
    glutAddMenuEntry("Exit", 99);

    glutAttachMenu(GLUT_RIGHT_BUTTON);
}

int main(int argc, char** argv)
{


    // Setting window properties.
    glutInit(&argc, argv);
    glutInitDisplayMode(GLUT_DOUBLE | GLUT_RGBA | GLUT_DEPTH);
    glutInitWindowSize(screenWidth, screenHeight);
    glutInitWindowPosition(100, 100);
    glutCreateWindow("Shader and Material");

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

    LoadObjects("../TestModels_HW2/Ivysaur/Ivysaur.obj");

    CreateCamera();
    CreateShaderLib();
    SetupMenu();
    // Register callback functions.
    glutDisplayFunc(RenderSceneCB);
    glutIdleFunc(RenderSceneCB);
    glutReshapeFunc(ReshapeCB);
    glutSpecialFunc(ProcessSpecialKeysCB);
    glutKeyboardFunc(ProcessKeysCB);
    glutMouseWheelFunc(MouseWheelCB);
    glutMouseFunc(MouseCB);
    glutMotionFunc(MotionCB);



    // Start rendering loop.
    glutMainLoop();

    return 0;
}
