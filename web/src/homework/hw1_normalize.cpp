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

