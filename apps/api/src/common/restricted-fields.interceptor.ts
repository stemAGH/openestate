import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import type { Request } from 'express';
import { maskApplicantPhoneFields, stripRestrictedFields, type JwtPayload } from '@openestate/shared';

/**
 * Drops restricted identifier fields (see RESTRICTED_FIELDS) from every
 * JSON response, at any depth, so no endpoint, present or future, can
 * return them: only the masked value leaves the server. This also cleans
 * audit rows stored by older releases on the way out.
 *
 * ponytail: handlers that write the response themselves (@Res(), e.g. the
 * report CSV/JSON streams) bypass interceptors; none of them select these
 * fields. Strip there too if one ever does.
 */
@Injectable()
export class RestrictedFieldsInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const user = ctx.switchToHttp().getRequest<Request>().user as JwtPayload | undefined;
    return next.handle().pipe(map((body) => {
      const clean = stripRestrictedFields(body);
      return user?.surface === 'staff' && user.canRevealContactPhones !== true
        ? maskApplicantPhoneFields(clean, new Set(user.contactPhoneCustomFieldKeys)) : clean;
    }));
  }
}
