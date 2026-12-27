	numChannels = texImage.channels();

	// Flip texture in vertical direction.
	// OpenCV has smaller y coordinate on top; while OpenGL has larger.
	cv::flip(texImage, texImage, 0);

	glGenTextures(1, &textureObj);
    glBindTexture(GL_TEXTURE_2D, textureObj);
    switch (numChannels) {
	case 1:
		glTexImage2D(GL_TEXTURE_2D, 0, GL_RED, imageWidth, imageHeight, 
						0, GL_RED, GL_UNSIGNED_BYTE, texImage.ptr());
		break;
	case 3:
		glTexImage2D(GL_TEXTURE_2D, 0, GL_RGB, imageWidth, imageHeight, 
						0, GL_BGR, GL_UNSIGNED_BYTE, texImage.ptr());
		break;
	case 4:
		glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, imageWidth, imageHeight, 
						0, GL_BGRA, GL_UNSIGNED_BYTE, texImage.ptr());
		break;
	default:
		std::cerr << "[ERROR] Unsupport texture format" << std::endl;
		break;
	}

	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
	// glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_REPEAT);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_REPEAT);
	
	glGenerateMipmap(GL_TEXTURE_2D);

	glBindTexture(GL_TEXTURE_2D, 0);
}

ImageTexture::~ImageTexture()
{
	glDeleteTextures(1, &textureObj);
	texImage.release();
}

void ImageTexture::Bind(GLenum textureUnit)
{
	glActiveTexture(textureUnit);
    glBindTexture(GL_TEXTURE_2D, textureObj);
}

