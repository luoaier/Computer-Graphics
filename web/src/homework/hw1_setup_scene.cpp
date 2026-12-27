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

