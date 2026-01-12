#include "material.h"
#include "shaderprog.h"
#include "imagetexture.h"

void PhongMaterial::Apply(PhongShadingDemoShaderProg* shader)
{
    if (!shader) return;

    glUniform3fv(shader->GetLocKa(), 1, glm::value_ptr(Ka));
    glUniform3fv(shader->GetLocKd(), 1, glm::value_ptr(Kd));
    glUniform3fv(shader->GetLocKs(), 1, glm::value_ptr(Ks));
    glUniform1f(shader->GetLocNs(), 0.4*Ns);

    if (mapKd) {
        glUniform1i(shader->GetLocHasMapKd(), 1); 
        glActiveTexture(GL_TEXTURE0);
        mapKd->Bind(GL_TEXTURE0); 
        glUniform1i(shader->GetLocMapKd(), 0); 
    }
    else {
        glUniform1i(shader->GetLocHasMapKd(), 0); 
    }
}
