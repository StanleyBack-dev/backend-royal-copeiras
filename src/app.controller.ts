import { Controller, Get } from "@nestjs/common";
import { readBuildInfo } from "./common/build/build-info.util";
import { Public } from "./common/decorators/public.decorator";

@Controller()
export class AppController {
  @Public()
  @Get()
  health() {
    return {
      service: "backend-royal-copeiras",
      status: "ok",
      graphql: "/graphql",
      ...readBuildInfo(),
    };
  }
}
