#ifndef SHADER_PROGRAM_H
#define SHADER_PROGRAM_H

#include "headers.h"

// ShaderProg Declarations.
class ShaderProg
{
public:
	ShaderProg();
	~ShaderProg();

	bool LoadFromFiles(const std::string vsFilePath, const std::string fsFilePath);
	void Bind() { glUseProgram(shaderProgId); };
	void UnBind() { glUseProgram(0); };

	GLint GetLocMVP() const { return locMVP; }
	GLuint GetProgramId() const { return shaderProgId; }

protected:
	// 子類別也需要存取 shaderProgId 與 locMVP
	GLuint shaderProgId;
	GLint locMVP;

	virtual void GetUniformVariableLocation();

private:
	GLuint AddShader(const std::string& sourceText, GLenum shaderType);
	static bool LoadShaderTextFromFile(const std::string filePath, std::string& sourceText);
};

// ------------------------------------------------------------------------------------------------

// VisMaterialShaderProg Declarations.
class VisMaterialShaderProg : public ShaderProg
{
public:
	VisMaterialShaderProg();
	~VisMaterialShaderProg();

	GLint GetLocKd() const { return locKd; }

protected:
	// locKd 必須是 protected，因為子類別的 override 會讀寫它
	void GetUniformVariableLocation() override;

	GLint locKd;  

};

#endif
