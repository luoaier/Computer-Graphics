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
