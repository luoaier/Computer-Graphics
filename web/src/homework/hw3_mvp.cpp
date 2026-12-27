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
