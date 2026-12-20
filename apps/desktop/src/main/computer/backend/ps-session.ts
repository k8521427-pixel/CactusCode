import { loadComputerSource } from './native-assets';
import { CACTUSCODE_BOUNDED_UIA_CSHARP, CACTUSCODE_HOST_CSHARP } from './native-source';

export const PS_SESSION = loadComputerSource('session.ps1')
  .replace('@@CACTUSCODE_HOST_CSHARP@@', () => CACTUSCODE_HOST_CSHARP)
  .replace('@@CACTUSCODE_BOUNDED_UIA_CSHARP@@', () => CACTUSCODE_BOUNDED_UIA_CSHARP);
