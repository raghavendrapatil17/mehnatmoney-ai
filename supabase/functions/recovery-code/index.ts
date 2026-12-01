import { recoverySetup } from '../_shared/recoverySetup.ts';

Deno.serve((request) => recoverySetup(request, (name) => Deno.env.get(name)));
