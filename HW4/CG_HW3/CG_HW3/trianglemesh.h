#ifndef TRIANGLEMESH_H
#define TRIANGLEMESH_H

#include <glew.h>
#include <freeglut.h>
#include <glm.hpp>
#include <gtc/type_ptr.hpp>

#include <vector>
#include <map>
#include <string>

#include "material.h"


// Vertex
struct VertexPTN {
    glm::vec3 position;
    glm::vec3 normal;
    glm::vec2 texcoord;

    VertexPTN() :
        position(0), normal(0, 1, 0), texcoord(0) {}

    VertexPTN(glm::vec3 p, glm::vec3 n, glm::vec2 uv)
        : position(p), normal(n), texcoord(uv) {}
};

// SubMesh
struct SubMesh {
    PhongMaterial* material;
    GLuint iboId;
    std::vector<unsigned int> vertexIndices;

    SubMesh() : material(nullptr), iboId(0) {}
};

// TriangleMesh
class TriangleMesh
{
public:
    TriangleMesh();
    ~TriangleMesh();

    bool LoadFromFile(const std::string& filePath, bool normalized = true);
    void CreateBuffers();
    void ShowInfo();


    GLuint GetVBO() const { return vboId; }
    std::vector<SubMesh>& GetSubMeshes() { return subMeshes; }

    static constexpr int Stride() { return sizeof(VertexPTN); }
    static constexpr size_t PositionOffsetBytes() { return offsetof(VertexPTN, position); }
    static constexpr size_t NormalOffsetBytes() { return offsetof(VertexPTN, normal); }
    static constexpr size_t TexcoordOffsetBytes() { return offsetof(VertexPTN, texcoord); }

    void Draw(PhongShadingDemoShaderProg* shader);
    glm::vec3 GetBoundingBoxCenter() const { return bboxCenter; }
    glm::vec3 GetBoundingBoxExtent() const { return bboxExtent; }

private:
    void FreeMaterialTextures();
    GLuint vboId;
    std::vector<VertexPTN> vertices;

    std::vector<SubMesh> subMeshes;
    std::map<std::string, PhongMaterial> materialLib;

    int numVertices;
    int numTriangles;
    glm::vec3 objCenter;
    glm::vec3 objExtent;
    glm::vec3 bboxCenter;
    glm::vec3 bboxExtent;

};



#endif
