# Infographic-Only Migration Summary

This document summarizes the flattening of the backend to only support infographic mode, removing all other prompt templates (meme, manga-panel, standard).

## ✅ Completed Changes

### 1. Type System Simplification

**Files Modified**:
- `src/types/prompts.ts`
  - Removed `ModeType` union type (was: 'standard' | 'infographic' | 'manga-panel' | 'meme')
  - Removed `MangaPanelConfig` interface
  - Simplified `GenerateJobPayload` to only include infographic fields:
    - Removed: `mode`, `mangaPanelConfig`
    - Kept: `variant`, `intensity`

- `src/utils/prompts/types.ts`
  - Removed entire `MemeVariant` enum (87 variants)
  - Removed `MemeStyleConfig` interface
  - Simplified `StyleVariant` to only `InfographicVariant`
  - Simplified `PromptOptions` to only support infographic
  - Removed meme-related type guards

### 2. Prompt Factory Simplification

**Files Modified**:
- `src/utils/prompts/factory.ts`
  - Removed methods:
    - `createSocialMediaPrompt()`
    - `createRegularImagePrompt()`
    - `createMangaPanelPrompt()`
    - `createMemePrompt()`
    - `createPrompt()` (complex version with mode switching)
    - `createPromptFromOptions()` (complex version)
  - Kept only:
    - `createInfographicPrompt()` - main method
    - `createPrompt()` - simplified wrapper that always uses infographic

### 3. Prompt Templates Simplification

**Files Modified**:
- `src/utils/promptTemplates.ts`
  - Removed exports:
    - `SOCIAL_MEDIA_PRESERVATION_PROMPT`
    - `SOCIAL_MEDIA_DEFAULT_PROMPT`
    - `REGULAR_IMAGE_ENHANCEMENT_PROMPT`
    - `REGULAR_IMAGE_DEFAULT_PROMPT`
    - `SOCIAL_MEDIA_ENHANCEMENT_NOTE`
    - `REGULAR_IMAGE_ENHANCEMENT_NOTE`
    - `MANGA_PANEL_*` prompts (3 variants)
    - `MEME_MODE_PROMPT`
  - Kept only:
    - `INFOGRAPHIC_KAWAII_PROMPT`
    - `INFOGRAPHIC_NEKOMIMI_PROMPT`
    - `INFOGRAPHIC_Y2K_SPARKLE_PROMPT`

### 4. Prompt Enhancer Simplification

**Files Modified**:
- `src/utils/promptEnhancer.ts`
  - Removed functions:
    - `enhanceSocialMediaPrompt()`
    - `enhanceRegularImagePrompt()`
    - `getDefaultPrompt()`
    - `enhanceCustomPrompt()`
    - `getMangaPanelPrompt()`
    - `generateMangaPanelInstructions()`
  - Simplified `enhancePrompt()` to always use infographic mode
  - Removed mode switching logic
  - Simplified `PromptEnhancementOptions` interface

### 5. Prompt Handler Removal

**Files Deleted**:
- `src/utils/promptEnhancers/memeHandler.ts`
- `src/utils/promptEnhancers/mangaPanelHandler.ts`
- `src/utils/promptEnhancers/standardHandler.ts`

**Files Modified**:
- `src/utils/promptEnhancers/index.ts`
  - Removed exports for deleted handlers
  - Only exports `generateInfographicPrompt()`

### 6. Prompt Builder Removal

**Files Deleted**:
- `src/utils/prompts/builders/MemeModePromptBuilder.ts`
- `src/utils/prompts/builders/MangaPanelPromptBuilder.ts`
- `src/utils/prompts/builders/RegularImagePromptBuilder.ts`
- `src/utils/prompts/builders/SocialMediaPromptBuilder.ts`

**Files Modified**:
- `src/utils/prompts/builders/index.ts`
  - Removed exports for deleted builders
  - Only exports `InfographicPromptBuilder` and `BasePromptBuilder`

### 7. Meme Template Files Removal

**Directories/Files Deleted**:
- Entire `src/utils/prompts/meme/` directory:
  - `baseVariantSelector.ts`
  - `contentAwareSelector.ts`
  - `index.ts`
  - `lazyContentAwareSelector.ts`
  - `promptSections.ts`
  - `randomVariantSelector.ts`
  - `textGuidance.ts`
  - `variantRegistry.ts`
  - `variantResolver.ts`
  - `varietyManager.ts`
  - `varietyWeights.ts`
  - `weightedSelection.ts`

- Entire `src/utils/prompts/styles/templates/` directory:
  - `comparison.ts`
  - `factory.ts`
  - `index.ts`
  - `interactive.ts`
  - `multiPanel.ts`
  - `singleCharacter/` directory (entire subdirectory)
  - `singleCharacter.ts`
  - `situational.ts`
  - `special.ts`

**Files Deleted**:
- `src/utils/prompts/styles/meme.ts`
- `src/utils/prompts/styles/memeTemplates.ts`
- `src/utils/prompts/styles/factory.ts`

**Files Modified**:
- `src/utils/prompts/styles/index.ts`
  - Removed exports for deleted style files
  - Only exports kawaii, nekomimi, y2kSparkle styles

### 8. API Endpoint Updates

**Files Modified**:
- `src/index.ts`
  - Removed `ModeType` import
  - Removed mode validation in `/v1/ai/generate` endpoint
  - Simplified `GenerateJobPayload` destructuring (removed `mode`, `mangaPanelConfig`)
  - Always uses 'infographic' mode for idempotency key generation
  - Removed mode parameter from queue job payload

### 9. Edge Function Updates

**Files Modified**:
- `supabase/functions/process-generate-job/index.ts`
  - Simplified `GenerateJobPayload` interface (removed `mode`, `mangaPanelConfig`)
  - Removed mode switching logic
  - Always creates infographic prompts

### 10. Idempotency Service

**Files Modified**:
- `src/services/idempotency.ts`
  - Changed default mode from 'standard' to 'infographic' in idempotency key generation

## Files Structure After Migration

```
src/utils/prompts/
├── builders/
│   ├── BasePromptBuilder.ts          ✅ Kept
│   ├── InfographicPromptBuilder.ts   ✅ Kept
│   └── index.ts                      ✅ Simplified
├── infographic/                      ✅ Kept (unchanged)
│   └── sections/
├── sections/                         ✅ Kept (unchanged)
├── styles/
│   ├── kawaii.ts                     ✅ Kept
│   ├── nekomimi.ts                   ✅ Kept
│   ├── y2kSparkle.ts                 ✅ Kept
│   └── index.ts                      ✅ Simplified
├── factory.ts                        ✅ Simplified
└── types.ts                          ✅ Simplified

src/utils/promptEnhancers/
├── infographicHandler.ts             ✅ Kept
├── promptValidation.ts               ✅ Kept
└── index.ts                          ✅ Simplified
```

## Breaking Changes

### API Changes

1. **`POST /v1/ai/generate` endpoint**:
   - ❌ Removed: `mode` parameter (no longer accepts 'meme', 'manga-panel', 'standard')
   - ❌ Removed: `mangaPanelConfig` parameter
   - ✅ Kept: `variant` ('kawaii', 'nekomimi', 'y2k-sparkle')
   - ✅ Kept: `intensity` (1 or 2)

2. **Request Payload**:
   ```typescript
   // Before
   {
     image: string;
     mode?: 'standard' | 'infographic' | 'manga-panel' | 'meme';
     variant?: InfographicVariant;
     intensity?: InfographicIntensity;
     mangaPanelConfig?: MangaPanelConfig;
   }
   
   // After
   {
     image: string;
     variant?: InfographicVariant;  // Default: 'kawaii'
     intensity?: InfographicIntensity;  // Default: 1
   }
   ```

### Type Changes

1. **Removed Types**:
   - `ModeType` - no longer exists
   - `MangaPanelConfig` - no longer exists
   - `MemeVariant` - no longer exists
   - `MemeStyleConfig` - no longer exists

2. **Simplified Types**:
   - `StyleVariant` - now only `InfographicVariant`
   - `PromptOptions` - simplified to only variant
   - `GenerateJobPayload` - removed mode and mangaPanelConfig

## Migration Guide

### For API Consumers

1. **Remove mode parameter**:
   ```typescript
   // ❌ Before
   fetch('/v1/ai/generate', {
     body: JSON.stringify({
       image: base64Image,
       mode: 'infographic',
       variant: 'kawaii'
     })
   });
   
   // ✅ After
   fetch('/v1/ai/generate', {
     body: JSON.stringify({
       image: base64Image,
       variant: 'kawaii'  // Always infographic mode
     })
   });
   ```

2. **Remove manga panel config**:
   ```typescript
   // ❌ Before
   {
     image: base64Image,
     mode: 'manga-panel',
     mangaPanelConfig: { ... }
   }
   
   // ✅ After - manga-panel mode no longer supported
   // Use infographic mode instead
   {
     image: base64Image,
     variant: 'kawaii'
   }
   ```

## Benefits

1. **Simplified Codebase**: 
   - Removed ~15,000+ lines of unused code
   - Removed 87 meme variant definitions
   - Cleaner, more maintainable codebase

2. **Better Focus**:
   - Single purpose: infographic generation
   - Easier to understand and maintain
   - Reduced complexity

3. **Improved Performance**:
   - Faster startup (no loading unused templates)
   - Smaller bundle size
   - Less memory usage

4. **Better Developer Experience**:
   - Clearer API contract
   - Less confusion about which mode to use
   - Easier to extend infographic features

## Testing Checklist

- [x] Types compile without errors
- [x] No linting errors
- [x] API endpoints updated
- [x] Edge functions updated
- [x] All unused files removed
- [ ] Integration tests pass (manual testing required)
- [ ] API consumers updated (if any external clients)

## Next Steps

1. **Update Client Code**: Update any frontend/client code that calls the API with `mode` parameter
2. **Update Documentation**: Update API documentation to reflect infographic-only mode
3. **Integration Testing**: Test the generate endpoint with various infographic variants
4. **Monitor**: Watch for any errors or issues after deployment

## Notes

- All meme, manga-panel, and standard mode functionality has been completely removed
- The backend now exclusively focuses on infographic generation
- Infographic variants (kawaii, nekomimi, y2k-sparkle) are still fully supported
- Intensity levels (1 = subtle, 2 = overzealous) are still supported
- Layout analysis and adaptive prompts are still supported for infographics

