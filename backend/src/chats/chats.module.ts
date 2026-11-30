import { Module } from "@nestjs/common";
import { BusinessesModule } from "../businesses/businesses.module";
import { ChatsController } from "./chats.controller";
import { ChatsService } from "./chats.service";

@Module({ imports: [BusinessesModule], controllers: [ChatsController], providers: [ChatsService] })
export class ChatsModule {}
