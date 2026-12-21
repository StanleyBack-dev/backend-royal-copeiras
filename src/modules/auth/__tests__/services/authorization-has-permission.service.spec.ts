import { Repository } from "typeorm";
import { GROUP_PERMISSIONS } from "../../constants/group-permissions.constant";
import { AuthPermission } from "../../enums/auth-permission.enum";
import { AuthorizationService } from "../../services/authorization.service";
import { UserEntity } from "../../../users/entities/user.entity";
import { UserGroup } from "../../../users/enums/user-group.enum";

describe("AuthorizationService.hasPermissionForUserId", () => {
  let userRepository: jest.Mocked<Repository<UserEntity>>;
  let service: AuthorizationService;

  beforeEach(() => {
    userRepository = {
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<UserEntity>>;
    service = new AuthorizationService(userRepository);
  });

  it("follows the permissions of the user's group", async () => {
    for (const group of Object.values(UserGroup)) {
      userRepository.findOne.mockResolvedValue({ group } as UserEntity);

      await expect(
        service.hasPermissionForUserId("user-1", AuthPermission.READ_EMPLOYEES),
      ).resolves.toBe(
        GROUP_PERMISSIONS[group].includes(AuthPermission.READ_EMPLOYEES),
      );
    }
  });

  it("answers false for an unknown user instead of failing", async () => {
    userRepository.findOne.mockResolvedValue(null);

    await expect(
      service.hasPermissionForUserId("user-x", AuthPermission.READ_EMPLOYEES),
    ).resolves.toBe(false);
  });
});
