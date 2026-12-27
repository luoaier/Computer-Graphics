void Skybox::CreateSphere3D(const int nSlices, const int nStacks, const float radius, 
					std::vector<VertexPT>& vertices, std::vector<unsigned int>& indices)
{
	const int numPhi = nSlices;
	const int numTheta = nStacks;
	// Phi range: from 0 to 2PI.
	// Theta range: from PI/2 to -PI/2.
	const float phiStart = 0.0f;
	const float thetaStart = 0.5f * glm::pi<float>();
	const float phiOffset = 2.0f * glm::pi<float>() / (float)numPhi;
	const float thetaOffset = -glm::pi<float>() / (float)numTheta;
	for (int t = 0; t <= numTheta; ++t) {
		for (int p = 0; p <= numPhi; ++p) {
			float phi = phiStart + p * phiOffset;
			float theta = thetaStart + t * thetaOffset;
			// std::cout << glm::degrees<float>(phi) << " " << glm::degrees<float>(theta) << std::endl;
			glm::vec2 uv = glm::vec2((float)p / (float)numPhi, (float)t / (float)numTheta);
			// std::cout << uv.x << " " << uv.y << std::endl;
			float x = radius * std::cosf(theta) * std::cosf(phi);
			float y = radius * std::sinf(theta);
			float z = radius * std::cosf(theta) * std::sinf(phi);
			
			VertexPT vt = VertexPT(glm::vec3(x, y, z), uv);
			vertices.push_back(vt);
		}
	}

