#include "material.h"
#include "shaderprog.h"
#include "imagetexture.h"

void PhongMaterial::Apply(PhongShadingDemoShaderProg* shader)
{
    if (!shader) return;

    // 為了安全，建議這裡還是 Bind 一下，除非你很確定外面有做
    // shader->Bind(); 

    // ===== material (給 FS 用) =====
    // 注意：因為我們現在是在 FS 算光，所以傳進去的 Uniform Location 要對應 FS 的變數
    glUniform3fv(shader->GetLocKa(), 1, glm::value_ptr(Ka));
    glUniform3fv(shader->GetLocKd(), 1, glm::value_ptr(Kd));
    glUniform3fv(shader->GetLocKs(), 1, glm::value_ptr(Ks));
    glUniform1f(shader->GetLocNs(), 0.4*Ns);

    // ===== texture (給 FS 用) =====
    if (mapKd) {
        glUniform1i(shader->GetLocHasMapKd(), 1); // 傳入 1 (True)
        // 綁定 Texture 到 Unit 0
        glActiveTexture(GL_TEXTURE0);
        mapKd->Bind(GL_TEXTURE0); // 這裡有些 Library 是直接 Bind
        glUniform1i(shader->GetLocMapKd(), 0); // 告訴 Shader 貼圖在 Unit 0
    }
    else {
        glUniform1i(shader->GetLocHasMapKd(), 0); // 傳入 0 (False)
    }
}
