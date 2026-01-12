#include "TriangleMesh.h"
#include <unordered_map>
//------------------------------------------------------------
// 類別：TriangleMesh
// 功能：負責載入 .OBJ 模型、建立 Vertex/Index Buffer、並管理模型資料
//------------------------------------------------------------

//======================== 建構與解構 ========================

// 建構子：初始化所有變數
TriangleMesh::TriangleMesh()
{
	// 頂點數與三角形數初始為 0
	numVertices = 0;
	numTriangles = 0;

	// 模型中心初始在原點
	objCenter = glm::vec3(0.0f, 0.0f, 0.0f);

	// OpenGL buffer 的 ID 先設為 0
	vboId = 0;   // Vertex Buffer Object
	iboId = 0;   // Index Buffer Object
}

// 解構子：釋放資源，避免記憶體或 GPU buffer 洩漏
TriangleMesh::~TriangleMesh()
{
    std::cout << "[TriangleMesh] Destructor called, releasing GPU buffers..." << std::endl;
	// 清空 CPU 端的容器
	vertices.clear();
	vertexIndices.clear();

	// 刪除 GPU 端的 buffer
	glDeleteBuffers(1, &vboId);
	glDeleteBuffers(1, &iboId);
    std::cout << "[TriangleMesh] Memory released" << std::endl;
}

// 小工具：更新中心與統計
static inline void ComputeCenterAndStats(
    const std::vector<VertexPTN>& verts,
    int& outNumVerts,
    int& outNumTris,
    const std::vector<unsigned int>& indices,
    glm::vec3& outCenter)
{
    outNumVerts = (int)verts.size();
    outNumTris = (int)(indices.size() / 3);

    if (verts.empty()) { outCenter = glm::vec3(0.0f); return; }

    glm::vec3 minv(+std::numeric_limits<float>::max());
    glm::vec3 maxv(-std::numeric_limits<float>::max());
    for (const auto& v : verts) {
        minv = glm::min(minv, v.position);
        maxv = glm::max(maxv, v.position);
    }
    outCenter = 0.5f * (minv + maxv);
}

// OBJ 角落鍵 (P/T/N) → 去重後建立共享頂點
struct VertexKey { int p, t, n; };
struct VertexKeyEq {
    bool operator()(const VertexKey& a, const VertexKey& b) const {
        return a.p == b.p && a.t == b.t && a.n == b.n;
    }
};
struct VertexKeyHash {
    size_t operator()(const VertexKey& k) const {
        // FNV-1a 混合三個 int（簡單耐用）
        size_t h = 1469598103934665603ull;
        auto mix = [&](int v) {
            size_t x = (size_t)(v) ^ ((size_t)v << 13);
            h ^= x; h *= 1099511628211ull;
            };
        mix(k.p); mix(k.t); mix(k.n);
        return h;
    }
};

//======================== 模型載入 ========================

// 功能：從檔案路徑讀取 .OBJ 模型資料，並可選擇是否正規化 (有改)
bool TriangleMesh::LoadFromFile(const std::string& filePath, const bool normalized)
{
    vertices.clear();
    vertexIndices.clear();

    std::ifstream fin(filePath);
    if (!fin.is_open()) {
        std::cerr << "[LoadFromFile] Cannot open file: " << filePath << std::endl;
        return false;
    }

    // 暫存 OBJ 的 v/vt/vn（原始 1-based/也可能負索引）
    std::vector<glm::vec3> posBuf;
    std::vector<glm::vec2> uvBuf;
    std::vector<glm::vec3> nrmBuf;
    posBuf.reserve(10000); uvBuf.reserve(10000); nrmBuf.reserve(10000);

    auto fetchIdx = [](int idx, int N) { return (idx > 0) ? (idx - 1) : (N + idx); };

    // P/T/N 去重表
    std::unordered_map<VertexKey, unsigned, VertexKeyHash, VertexKeyEq> vmap;
    vmap.reserve(20000);

    auto parseOne = [](const std::string& s, int& pi, int& ti, int& ni) {
        pi = ti = ni = 0;
        int a = (int)s.find('/');
        if (a == (int)std::string::npos) { pi = std::stoi(s); return; }
        int b = (int)s.find('/', a + 1);
        pi = std::stoi(s.substr(0, a));
        if (b == (int)std::string::npos) { // a/b
            std::string t = s.substr(a + 1);
            if (!t.empty()) ti = std::stoi(t);
        }
        else { // a/b/c 或 a//c
            std::string t = s.substr(a + 1, b - a - 1);
            std::string n = s.substr(b + 1);
            if (!t.empty()) ti = std::stoi(t);
            if (!n.empty()) ni = std::stoi(n);
        }
        };

    auto emitIndexFor = [&](int pi, int ti, int ni)->unsigned {
        VertexKey key{ pi, ti, ni };
        auto it = vmap.find(key);
        if (it != vmap.end()) return it->second;

        VertexPTN v{};
        if (pi != 0 && !posBuf.empty()) v.position = posBuf[fetchIdx(pi, (int)posBuf.size())];
        if (ti != 0 && !uvBuf.empty())  v.texcoord = uvBuf[fetchIdx(ti, (int)uvBuf.size())];
        else v.texcoord = glm::vec2(0.0f);
        if (ni != 0 && !nrmBuf.empty()) v.normal = nrmBuf[fetchIdx(ni, (int)nrmBuf.size())];
        else v.normal = glm::vec3(0, 0, 1);

        vertices.push_back(v);
        unsigned id = (unsigned)vertices.size() - 1;
        vmap.emplace(key, id);
        return id;
        };

    std::string line;
    while (std::getline(fin, line)) {
        if (line.empty() || line[0] == '#') continue;
        std::istringstream iss(line);
        std::string tag; iss >> tag;

        if (tag == "v") {
            glm::vec3 p; iss >> p.x >> p.y >> p.z; posBuf.push_back(p);
        }
        else if (tag == "vt") {
            glm::vec2 t; iss >> t.x >> t.y; uvBuf.push_back(t);
        }
        else if (tag == "vn") {
            glm::vec3 n; iss >> n.x >> n.y >> n.z; nrmBuf.push_back(n);
        }
        else if (tag == "f") {
            std::vector<std::string> tokens; tokens.reserve(8);
            std::string tk; while (iss >> tk) tokens.push_back(tk);
            if (tokens.size() < 3) continue;

            // 角落轉 index
            std::vector<unsigned> corner; corner.reserve(tokens.size());
            for (auto& s : tokens) {
                int pi = 0, ti = 0, ni = 0;
                parseOne(s, pi, ti, ni);
                corner.push_back(emitIndexFor(pi, ti, ni));
            }
            // 扇形三角化
            for (size_t i = 1; i + 1 < corner.size(); ++i) {
                vertexIndices.push_back(corner[0]);
                vertexIndices.push_back(corner[i]);
                vertexIndices.push_back(corner[i + 1]);
            }
        }
    }
    fin.close();

    // 正規化：中心至原點、最大邊長=1
    if (normalized && !vertices.empty()) {
        glm::vec3 minv(+std::numeric_limits<float>::max());
        glm::vec3 maxv(-std::numeric_limits<float>::max());
        for (const auto& v : vertices) {
            minv = glm::min(minv, v.position);
            maxv = glm::max(maxv, v.position);
        }
        glm::vec3 center = 0.5f * (minv + maxv);
        glm::vec3 ext = maxv - minv;
        float maxLen = std::max(ext.x, std::max(ext.y, ext.z));
        float s = (maxLen > 0.0f) ? (1.0f / maxLen) : 1.0f;
        for (auto& v : vertices) v.position = (v.position - center) * s;
    }

    // 更新統計（numVertices/numTriangles/objCenter）
    ComputeCenterAndStats(vertices, numVertices, numTriangles, vertexIndices, objCenter);
    PrintMeshInfo();
    return true;
}

//======================== 建立 GPU Buffer ========================

// 功能：建立 OpenGL 的 Vertex Buffer Object (VBO) 與 Index Buffer Object (IBO)   (有改)
void TriangleMesh::CreateBuffers()
{
    // 先刪除舊 buffer（避免記憶體外洩）
    if (vboId) glDeleteBuffers(1, &vboId);
    if (iboId) glDeleteBuffers(1, &iboId);

    glGenBuffers(1, &vboId);
    glBindBuffer(GL_ARRAY_BUFFER, vboId);
    glBufferData(GL_ARRAY_BUFFER,
        vertices.size() * sizeof(VertexPTN),
        vertices.empty() ? nullptr : vertices.data(),
        GL_STATIC_DRAW);

    glGenBuffers(1, &iboId);
    glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, iboId);
    glBufferData(GL_ELEMENT_ARRAY_BUFFER,
        vertexIndices.size() * sizeof(unsigned int),
        vertexIndices.empty() ? nullptr : vertexIndices.data(),
        GL_STATIC_DRAW);

    // 更新統計
    ComputeCenterAndStats(vertices, numVertices, numTriangles, vertexIndices, objCenter);

    // 可解綁（選擇）
    glBindBuffer(GL_ARRAY_BUFFER, 0);
    glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, 0);
}

//======================== 頂點變換 ========================

// 功能：將 MVP 矩陣套用到所有頂點（CPU端運算）
// ※ 不用修改這段，老師給的版本已正確
void TriangleMesh::ApplyTransformCPU(const glm::mat4x4& mvpMatrix)
{
	for (int i = 0; i < numVertices; ++i) {
		glm::vec4 p = mvpMatrix * glm::vec4(vertices[i].position, 1.0f);
		if (p.w != 0.0f) {
			float inv = 1.0f / p.w;
			vertices[i].position.x = p.x * inv;
			vertices[i].position.y = p.y * inv;
			vertices[i].position.z = p.z * inv;
		}
	}
}

//======================== 除錯輸出 ========================

// 功能：列印模型資訊（用於確認載入正確性）
void TriangleMesh::PrintMeshInfo() const
{
	std::cout << "[*] Mesh Information: " << std::endl;
	std::cout << "# Vertices: " << numVertices << std::endl;
	std::cout << "# Triangles: " << numTriangles << std::endl;
	std::cout << "Center: (" << objCenter.x << " , " << objCenter.y << " , " << objCenter.z << ")" << std::endl;
}
