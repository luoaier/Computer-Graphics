#ifndef SHADER_PROGRAM_H
#define SHADER_PROGRAM_H

#include "headers.h"

// ShaderProg Declarations.
class ShaderProg
{
public:
	// ShaderProg Public Methods.
	ShaderProg();
	~ShaderProg();

	bool LoadFromFiles(const std::string vsFilePath, const std::string fsFilePath);
	void Bind() { glUseProgram(shaderProgId); };
	void UnBind() { glUseProgram(0); };

	GLint GetLocMVP() const { return locMVP; }

protected:
	// ShaderProg Protected Methods.
	virtual void GetUniformVariableLocation();

	// ShaderProg Protected Data.
	GLuint shaderProgId;

private:
	// ShaderProg Private Methods.
	GLuint AddShader(const std::string& sourceText, GLenum shaderType);
	static bool LoadShaderTextFromFile(const std::string filePath, std::string& sourceText);

	// ShaderProg Private Data.
	GLint locMVP;
};

// ------------------------------------------------------------------------------------------------

// FillColorShaderProg Declarations.
class FillColorShaderProg : public ShaderProg
{
public:
	// FillColorShaderProg Public Methods.
	FillColorShaderProg();
	~FillColorShaderProg();

	GLint GetLocFillColor() const { return locFillColor; }

protected:
	// FillColorShaderProg Protected Methods.
	void GetUniformVariableLocation();

private:
	// FillColorShaderProg Private Data.
	GLint locFillColor;
};

// ------------------------------------------------------------------------------------------------

// PhongShadingDemoShaderProg Declarations.
class PhongShadingDemoShaderProg : public ShaderProg
{
public:
	// PhongShadingDemoShaderProg Public Methods.
	PhongShadingDemoShaderProg();
	~PhongShadingDemoShaderProg();

	GLint GetLocM() const { return locM; }
	GLint GetLocNM() const { return locNM; }
	GLint GetLocCameraPos() const { return locCameraPos; }
	GLint GetLocKa() const { return locKa; }
	GLint GetLocKd() const { return locKd; }
	GLint GetLocKs() const { return locKs; }
	GLint GetLocNs() const { return locNs; }
	GLint GetLocAmbientLight() const { return locAmbientLight; }
	GLint GetLocDirLightDir() const { return locDirLightDir; }
	GLint GetLocDirLightRadiance() const { return locDirLightRadiance; }
	GLint GetLocPointLightPos() const { return locPointLightPos; }
	GLint GetLocPointLightIntensity() const { return locPointLightIntensity; }
	// -------------------------------------------------------
	// Add your methods for spot light.
	// -------------------------------------------------------
	GLint GetLocSpotLightPos() const { return locSpotLightPos; }
	GLint GetLocSpotLightDir() const { return locSpotLightDir; }
	GLint GetLocSpotLightIntensity() const { return locSpotLightIntensity; }
	GLint GetLocSpotLightCosFalloff() const { return locSpotLightCosFalloff; }
	GLint GetLocSpotLightCosTotal() const { return locSpotLightCosTotal; }
	GLint GetLocKdMaterial() const { return locKdMaterial; }


	// -------------------------------------------------------
	// Add your methods for supporting textures.
	// -------------------------------------------------------
	GLint GetLocMapKd() const { return locMapKd; }
	GLint GetLocHasMapKd() const { return locHasMapKd; }
	GLint GetLocViewMatrix() const { return locViewMatrix; }
	GLint GetLocBboxCenter() const { return locBboxCenter; }
	GLint GetLocBboxExtent() const { return locBboxExtent; }


protected:
	// PhongShadingDemoShaderProg Protected Methods.
	void GetUniformVariableLocation();

private:
	// PhongShadingDemoShaderProg Public Data.
	// Transformation matrix.
	GLint locM;
	GLint locNM;
	GLint locCameraPos;
	// Material properties.
	GLint locKa;
	GLint locKd;
	GLint locKs;
	GLint locNs;
	// Light data.
	GLint locAmbientLight;
	GLint locDirLightDir;
	GLint locDirLightRadiance;
	GLint locPointLightPos;
	GLint locPointLightIntensity;
	// -------------------------------------------------------
	// Add your data for spot light.
	// -------------------------------------------------------
	GLint locSpotLightPos;
	GLint locSpotLightDir;
	GLint locSpotLightIntensity;
	GLint locSpotLightCosFalloff;
	GLint locSpotLightCosTotal;

	// Texture data.
	// -------------------------------------------------------
	// Add your data for supporting textures.
	// -------------------------------------------------------
	GLint locMapKd;
	GLint locHasMapKd;
	GLint locKdMaterial;
	GLint locViewMatrix;
	GLint locBboxCenter; // 記錄 Shader 變數 bboxCenter 的位置
	GLint locBboxExtent; // 記錄 Shader 變數 bboxExtent 的位置

};

// ------------------------------------------------------------------------------------------------

// SkyboxShaderProg Declarations.
class SkyboxShaderProg : public ShaderProg
{
public:
	// SkyboxShaderProg Public Methods.
	SkyboxShaderProg();
	~SkyboxShaderProg();

	GLint GetLocMapKd() const { return locMapKd; }
	GLint GetLocSkyRotY() const { return locSkyRotY; }


protected:
	// PhongShadingDemoShaderProg Protected Methods.
	void GetUniformVariableLocation();

private:
	// SkyboxShaderProg Public Data.
	GLint locMapKd;
	GLint locSkyRotY;   // ★ 新增這個
};

#endif
