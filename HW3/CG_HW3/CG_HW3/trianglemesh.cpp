#include "TriangleMesh.h"
#include <unordered_map>
#include <gtx/component_wise.hpp>   

// ------------------------------------------------------------
// HW2 TriangleMesh
// 支援：多材質、多 subMesh、mtllib/usemtl、每個材質分 IBO
// ------------------------------------------------------------

// ======================= Constructor / Destructor =======================

TriangleMesh::TriangleMesh()
{
    vboId = 0;
    numVertices = 0;
    numTriangles = 0;
    objCenter = glm::vec3(0.0f);
    objExtent = glm::vec3(0.0f);
}

TriangleMesh::~TriangleMesh()
{
    FreeMaterialTextures();
    // 刪掉 VBO
    if (vboId)
        glDeleteBuffers(1, &vboId);

    // 刪掉所有 submesh 的 IBO
    for (auto& sm : subMeshes) {
        if (sm.iboId)
            glDeleteBuffers(1, &sm.iboId);
    }
}


// ======================= Vertex =======================

struct VertexKey { int p, t, n; };

struct VertexKeyEq {
    bool operator()(const VertexKey& a, const VertexKey& b) const {
        return (a.p == b.p && a.t == b.t && a.n == b.n);
    }
};

struct VertexKeyHash {
    size_t operator()(const VertexKey& k) const {
        size_t h = 1469598103934665603ull;
        auto mix = [&](int v) {
            size_t x = (size_t)v ^ ((size_t)v << 13);
            h ^= x;
            h *= 1099511628211ull;
            };
        mix(k.p); mix(k.t); mix(k.n);
        return h;
    }
};

void TriangleMesh::FreeMaterialTextures()
{
    for (auto& kv : materialLib) {
        PhongMaterial& m = kv.second;
        if (m.GetMapKd()) {
            delete m.GetMapKd();
            m.SetMapKd(nullptr);
        }
    }
}

// ======================= Load OBJ + MTL =======================

bool TriangleMesh::LoadFromFile(const std::string& filePath, const bool normalized)
{
    // 清空舊資料
    FreeMaterialTextures();
    vertices.clear();
    subMeshes.clear();
    materialLib.clear();

    numVertices = 0;
    numTriangles = 0;
    objCenter = glm::vec3(0.0f);
    objExtent = glm::vec3(0.0f);

    // 打開 OBJ
    std::ifstream fin(filePath);
    if (!fin.is_open()) {
        std::cerr << "[LoadFromFile] Cannot open OBJ: " << filePath << std::endl;
        return false;
    }

    // 取得路徑（用來載入 .mtl）
    std::string dir;
    size_t slash = filePath.find_last_of("/\\");
    dir = (slash != std::string::npos ? filePath.substr(0, slash + 1) : "");

    // 暫存 v / vt / vn
    std::vector<glm::vec3> posBuf;
    std::vector<glm::vec2> uvBuf;
    std::vector<glm::vec3> nrmBuf;

    // 去重索引表
    std::unordered_map<VertexKey, unsigned, VertexKeyHash, VertexKeyEq> vmap;

    auto fetchIdx = [](int idx, int N) {
        return (idx > 0 ? idx - 1 : N + idx);
        };

    // 解析 face 中的 “P/T/N”
    auto parseOne = [&](const std::string& s, int& pi, int& ti, int& ni) {
        pi = ti = ni = 0;
        int a = (int)s.find('/');
        if (a < 0) {
            pi = std::stoi(s);
            return;
        }
        int b = (int)s.find('/', a + 1);

        pi = std::stoi(s.substr(0, a));

        if (b < 0) {
            std::string t = s.substr(a + 1);
            if (!t.empty()) ti = std::stoi(t);
        }
        else {
            std::string t = s.substr(a + 1, b - a - 1);
            std::string n = s.substr(b + 1);
            if (!t.empty()) ti = std::stoi(t);
            if (!n.empty()) ni = std::stoi(n);
        }
        };

    // 建立新頂點（去重後）
    auto emitIndexFor = [&](int pi, int ti, int ni) -> unsigned {
        VertexKey key{ pi, ti, ni };
        auto it = vmap.find(key);
        if (it != vmap.end())
            return it->second;

        VertexPTN v{};
        if (pi) v.position = posBuf[fetchIdx(pi, (int)posBuf.size())];
        if (ti) v.texcoord = uvBuf[fetchIdx(ti, (int)uvBuf.size())];
        if (ni) v.normal = nrmBuf[fetchIdx(ni, (int)nrmBuf.size())];

        vertices.push_back(v);
        unsigned id = (unsigned)vertices.size() - 1;
        vmap.emplace(key, id);
        return id;
        };

    // 目前使用中的 submesh
    SubMesh* cur = nullptr;

    // ===== 讀取 OBJ =====
    std::string line;
    while (std::getline(fin, line)) {
        if (line.empty() || line[0] == '#') continue;

        std::istringstream ss(line);
        std::string tag; ss >> tag;

        if (tag == "v") {
            glm::vec3 p; ss >> p.x >> p.y >> p.z;
            posBuf.push_back(p);
        }
        else if (tag == "vt") {
            glm::vec2 t; ss >> t.x >> t.y;
            uvBuf.push_back(t);
        }
        else if (tag == "vn") {
            glm::vec3 n; ss >> n.x >> n.y >> n.z;
            nrmBuf.push_back(n);
        }
        else if (tag == "mtllib") {
            // ===== 讀 .MTL =====
            std::string mtlName; ss >> mtlName;
            std::ifstream fm(dir + mtlName);
            if (!fm.is_open()) continue;

            std::string L;
            PhongMaterial* mtl = nullptr;

            while (std::getline(fm, L)) {
                if (L.empty() || L[0] == '#') continue;

                std::stringstream ms(L);
                std::string t; ms >> t;

                if (t == "newmtl") {
                    std::string name; ms >> name;
                    materialLib[name] = PhongMaterial();
                    materialLib[name].SetName(name);
                    mtl = &materialLib[name];
                }
                else if (t == "Ka" && mtl) {
                    float r, g, b; ms >> r >> g >> b;
                    mtl->SetKa(glm::vec3(r, g, b));
                }
                else if (t == "Kd" && mtl) {
                    float r, g, b; ms >> r >> g >> b;
                    mtl->SetKd(glm::vec3(r, g, b));
                }
                else if (t == "Ks" && mtl) {
                    float r, g, b; ms >> r >> g >> b;
                    mtl->SetKs(glm::vec3(r, g, b));
                }
                else if (t == "Ns" && mtl) {
                    float ns;
                    ms >> ns;
                    mtl->SetNs(ns);
                }
                else if ((t == "map_Kd" || t == "mapKd") && mtl) {
                    std::string texName;
                    ms >> texName;
                    if (!texName.empty()) {
                        std::string texPath = dir + texName;

                        ImageTexture* tex = new ImageTexture(texPath);
                        mtl->SetMapKd(tex);

                    }
                }
            }
        }
        else if (tag == "usemtl") {
            // ===== 新 subMesh =====
            std::string name; ss >> name;

            subMeshes.emplace_back();
            cur = &subMeshes.back();

            if (materialLib.find(name) != materialLib.end())
                cur->material = &materialLib[name];
        }
        else if (tag == "f") {
            if (!cur) {
                // 如果 OBJ 沒 usemtl → 建一個 default submesh
                subMeshes.emplace_back();
                cur = &subMeshes.back();
            }

            std::vector<std::string> tokens;
            std::string tk;
            while (ss >> tk) tokens.push_back(tk);
            if (tokens.size() < 3) continue;

            std::vector<unsigned> corner;
            for (auto& s : tokens) {
                int pi, ti, ni;
                parseOne(s, pi, ti, ni);
                corner.push_back(emitIndexFor(pi, ti, ni));
            }

            for (size_t i = 1; i + 1 < corner.size(); ++i) {
                cur->vertexIndices.push_back(corner[0]);
                cur->vertexIndices.push_back(corner[i]);
                cur->vertexIndices.push_back(corner[i + 1]);
            }
        }
    }
    fin.close();

    // ===== Normalize =====
    if (normalized && !vertices.empty()) {
        glm::vec3 minv(1e30f), maxv(-1e30f);
        for (auto& v : vertices) {
            minv = glm::min(minv, v.position);
            maxv = glm::max(maxv, v.position);
        }

        glm::vec3 center = 0.5f * (minv + maxv);
        glm::vec3 ext = maxv - minv;

        float scale = 1.0f / glm::compMax(ext);


        for (auto& v : vertices)
            v.position = (v.position - center) * scale;
    }




    // ===== 統計 =====
    numVertices = vertices.size();
    numTriangles = 0;
    for (auto& sm : subMeshes)
        numTriangles += sm.vertexIndices.size() / 3;

    // ===== 算模型 bounding box =====
    if (!vertices.empty()) {
        glm::vec3 minv(1e30f), maxv(-1e30f);
        for (auto& v : vertices) {
            minv = glm::min(minv, v.position);
            maxv = glm::max(maxv, v.position);
        }
        objCenter = 0.5f * (minv + maxv);
        objExtent = maxv - minv;
    }

    // ===== 建立 VBO =====
    if (vboId) glDeleteBuffers(1, &vboId);
    glGenBuffers(1, &vboId);

    glBindBuffer(GL_ARRAY_BUFFER, vboId);
    glBufferData(GL_ARRAY_BUFFER,
        vertices.size() * sizeof(VertexPTN),
        vertices.data(),
        GL_STATIC_DRAW);
    glBindBuffer(GL_ARRAY_BUFFER, 0);

    // ===== 建立每個 submesh 的 IBO =====
    for (auto& sm : subMeshes) {
        if (sm.iboId) glDeleteBuffers(1, &sm.iboId);
        if (sm.vertexIndices.empty()) continue;

        glGenBuffers(1, &sm.iboId);
        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, sm.iboId);
        glBufferData(GL_ELEMENT_ARRAY_BUFFER,
            sm.vertexIndices.size() * sizeof(unsigned int),
            sm.vertexIndices.data(),
            GL_STATIC_DRAW);
    }
    glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, 0);

    // 1. 初始化極值
    glm::vec3 minBound(1e10f), maxBound(-1e10f);

    // 2. 遍歷所有頂點位置 (假設你的頂點資料結構裡有 position)
    for (const auto& v : vertices) {
        minBound = glm::min(minBound, v.position);
        maxBound = glm::max(maxBound, v.position);
    }

    // 3. 計算中心點與半長 (Extent)
    // 公式：Center = (Min + Max) / 2
    // 公式：Extent = (Max - Min) / 2
    bboxCenter = (minBound + maxBound) * 0.5f;
    bboxExtent = (maxBound - minBound) * 0.5f;

    return true;
}

// ======================= ShowInfo =======================
void TriangleMesh::CreateBuffers()
{
    // 已由 LoadFromFile() 完成初始化
}

void TriangleMesh::Draw(PhongShadingDemoShaderProg* shader)
{
    glBindBuffer(GL_ARRAY_BUFFER, vboId);

    glEnableVertexAttribArray(0); // position
    glEnableVertexAttribArray(1); // normal
    glEnableVertexAttribArray(2); // texcoord

    glVertexAttribPointer(0, 3, GL_FLOAT, GL_FALSE, sizeof(VertexPTN), (void*)0);
    glVertexAttribPointer(1, 3, GL_FLOAT, GL_FALSE, sizeof(VertexPTN), (void*)12);
    glVertexAttribPointer(2, 2, GL_FLOAT, GL_FALSE, sizeof(VertexPTN), (void*)24);

    for (auto& sm : subMeshes) {
        // material → shader（Ka/Kd/Ks/Ns/mapKd/hasMapKd）
        sm.material->Apply(shader);

        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, sm.iboId);
        glDrawElements(GL_TRIANGLES,
            (GLsizei)sm.vertexIndices.size(),
            GL_UNSIGNED_INT,
            0);
    }

    glDisableVertexAttribArray(0);
    glDisableVertexAttribArray(1);
    glDisableVertexAttribArray(2);

    glBindBuffer(GL_ARRAY_BUFFER, 0);
    glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, 0);
}


void TriangleMesh::ShowInfo()
{
    std::cout << "----------------------------------------\n";
    std::cout << "Vertices:  " << numVertices << "\n";
    std::cout << "Triangles: " << numTriangles << "\n";
    std::cout << "SubMeshes: " << subMeshes.size() << "\n";

    for (int i = 0; i < subMeshes.size(); ++i) {
        auto& sm = subMeshes[i];
        std::cout << "  [" << i << "] tris = "
            << sm.vertexIndices.size() / 3;

        if (sm.material)
            std::cout << ", material = " << sm.material->GetName();
        else
            std::cout << ", material = (none)";
        std::cout << "\n";
    }
    std::cout << "Center : " << objCenter.x << " " << objCenter.y << " " << objCenter.z << "\n";
    std::cout << "Extent : " << objExtent.x << " " << objExtent.y << " " << objExtent.z << "\n";
}
