import { deleteAccount } from '../_shared/deleteAccount.ts';

Deno.serve((request) => deleteAccount(request, (name) => Deno.env.get(name)));
