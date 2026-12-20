import {api} from './workspace';

export type Source = {
 document: string;
 revision: string;
 work_set: string;
 title: string;
 instructions: string[];
 tag: string | null;
 invitation_id: string | null;
};

export function myWorkSet() {
 return api.call<{source: Source; document: string}>('onboarding_mine');
}
