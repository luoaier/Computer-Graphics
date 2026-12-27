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
