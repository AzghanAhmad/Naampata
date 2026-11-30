import { Controller, Inject, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience } from "../common/decorators";
import { FILE_STORAGE, type FileStorage } from "./storage";
import { MAX_IMAGE_BYTES, validateImage } from "./image-validation";

@ApiTags("Uploads")
@ApiBearerAuth()
@Controller("uploads")
export class UploadsController {
  constructor(@Inject(FILE_STORAGE) private readonly storage: FileStorage) {}

  @Post()
  @Audience("USER")
  // No storage option: multer keeps the file in memory, which is what the validator and storage expect.
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } })
  @ApiOperation({ summary: "Upload one image (JPEG, PNG or WebP, up to 5 MB). Returns its public URL." })
  @ApiResponse({ status: 201, description: "{ url }" })
  async upload(@UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined) {
    const { ext } = validateImage(file);
    const saved = await this.storage.save(file!.buffer, ext);
    return { url: saved.url };
  }
}
