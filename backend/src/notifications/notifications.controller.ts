import { Controller, Get, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, CurrentUser } from "../common/decorators";
import { NotificationQueryDto } from "./dto/notification-query.dto";
import { NotificationsService } from "./notifications.service";

@ApiTags("Notifications")
@ApiBearerAuth()
@Audience("USER")
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "My notifications, newest first. Use ?unread=true for unread only." })
  @ApiResponse({ status: 200, description: "Paginated notifications." })
  list(@CurrentUser("id") userId: string, @Query() query: NotificationQueryDto) {
    return this.notifications.list(userId, query);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "How many notifications are unread." })
  @ApiResponse({ status: 200, description: "{ count }" })
  unreadCount(@CurrentUser("id") userId: string) {
    return this.notifications.unreadCount(userId);
  }

  @Patch("read-all")
  @ApiOperation({ summary: "Mark every notification as read." })
  @ApiResponse({ status: 200, description: "{ updated }" })
  readAll(@CurrentUser("id") userId: string) {
    return this.notifications.markAllRead(userId);
  }

  @Patch(":id/read")
  @ApiOperation({ summary: "Mark one notification as read." })
  @ApiResponse({ status: 200, description: "{ id, read }" })
  @ApiResponse({ status: 404, description: "Not your notification." })
  read(@CurrentUser("id") userId: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.notifications.markRead(userId, id);
  }
}
