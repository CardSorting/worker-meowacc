/**
 * Advanced Layout Analyzer
 * Deep analysis of image content to determine optimal infographic structure
 */

export interface LayoutAnalysis {
  layoutType: 'comparison' | 'timeline' | 'process' | 'hierarchical' | 'statistical' | 'narrative' | 'mixed' | 'unknown';
  detectedElements: {
    charts: boolean;
    graphs: boolean;
    tables: boolean;
    lists: boolean;
    images: boolean;
    textBlocks: number;
    numbers: number;
    icons: boolean;
  };
  complexity: 'simple' | 'moderate' | 'complex';
  recommendedStructure: {
    sections: number;
    flow: 'vertical' | 'horizontal' | 'grid' | 'radial';
    emphasis: 'visual' | 'text' | 'balanced';
  };
  confidence: number; // 0-1
}

const LAYOUT_PATTERNS = {
  comparison: [
    'vs', 'versus', 'compare', 'comparison', 'difference', 'similar', 'different',
    'before after', 'then now', 'old new', 'pros cons', 'advantages disadvantages'
  ],
  timeline: [
    'timeline', 'chronological', 'history', 'evolution', 'progress', 'journey',
    'steps', 'phases', 'stages', 'sequence', 'order', 'first', 'then', 'finally'
  ],
  process: [
    'process', 'workflow', 'procedure', 'method', 'how to', 'guide', 'tutorial',
    'steps', 'instructions', 'algorithm', 'flowchart', 'diagram'
  ],
  hierarchical: [
    'hierarchy', 'levels', 'tiers', 'categories', 'classification', 'taxonomy',
    'organization', 'structure', 'tree', 'pyramid', 'ranking'
  ],
  statistical: [
    'statistics', 'data', 'numbers', 'percentages', 'metrics', 'analytics',
    'chart', 'graph', 'bar', 'pie', 'line', 'trend', 'analysis'
  ],
  narrative: [
    'story', 'narrative', 'tale', 'journey', 'adventure', 'experience',
    'testimonial', 'case study', 'example', 'scenario'
  ],
} as const;

/**
 * Analyzes content to determine optimal layout structure
 */
export const analyzeLayout = (
  logContent?: string,
  prompt?: string,
  imageDescription?: string
): LayoutAnalysis => {
  const combinedText = [
    logContent || '',
    prompt || '',
    imageDescription || '',
  ].join(' ').toLowerCase();

  // Detect layout type
  let layoutType: LayoutAnalysis['layoutType'] = 'unknown';
  let maxScore = 0;

  (Object.entries(LAYOUT_PATTERNS) as Array<[keyof typeof LAYOUT_PATTERNS, readonly string[]]>).forEach(([type, patterns]) => {
    const score = patterns.reduce((acc, pattern) => {
      return acc + (combinedText.includes(pattern) ? 1 : 0);
    }, 0);
    
    if (score > maxScore) {
      maxScore = score;
      layoutType = type as Exclude<LayoutAnalysis['layoutType'], 'unknown' | 'mixed'>;
    }
  });

  // If no pattern matched, check for mixed indicators
  if (maxScore === 0) {
    const hasMultipleTypes = Object.entries(LAYOUT_PATTERNS).filter(([_, patterns]) => 
      patterns.some(pattern => combinedText.includes(pattern))
    ).length;
    
    if (hasMultipleTypes > 1) {
      layoutType = 'mixed';
    }
  }

  // Detect elements
  const detectedElements = {
    charts: /(chart|graph|bar|pie|line|scatter)/i.test(combinedText),
    graphs: /(graph|plot|diagram|visualization)/i.test(combinedText),
    tables: /(table|grid|matrix|spreadsheet)/i.test(combinedText),
    lists: /(list|bullet|numbered|item|element)/i.test(combinedText),
    images: /(image|photo|picture|illustration|visual)/i.test(combinedText),
    textBlocks: (combinedText.match(/(section|part|paragraph|block)/gi) || []).length,
    numbers: (combinedText.match(/\d+/g) || []).length,
    icons: /(icon|symbol|emblem|badge|marker)/i.test(combinedText),
  };

  // Calculate complexity
  const elementCount = Object.entries(detectedElements).reduce((acc, [key, val]) => {
    if (key === 'textBlocks' || key === 'numbers') {
      return acc + Math.min(val as number, 5);
    }
    return acc + ((val as boolean) ? 1 : 0);
  }, 0);
  
  let complexity: 'simple' | 'moderate' | 'complex' = 'simple';
  if (elementCount >= 6) {
    complexity = 'complex';
  } else if (elementCount >= 3) {
    complexity = 'moderate';
  }

  // Recommend structure
  let flow: 'vertical' | 'horizontal' | 'grid' | 'radial' = 'vertical';
  let emphasis: 'visual' | 'text' | 'balanced' = 'balanced';
  
  if (layoutType !== 'unknown' && layoutType !== 'mixed') {
    if (layoutType === 'timeline' || layoutType === 'process') {
      flow = 'horizontal';
    } else if (layoutType === 'comparison') {
      flow = 'grid';
      emphasis = 'visual';
    } else if (layoutType === 'hierarchical') {
      flow = 'radial';
      emphasis = 'visual';
    }
  }
  
  // Fallback emphasis detection
  if (emphasis === 'balanced') {
    if (detectedElements.textBlocks > 3) {
      emphasis = 'text';
    } else if (detectedElements.charts || detectedElements.graphs) {
      emphasis = 'visual';
    }
  }

  const sections = Math.max(2, Math.min(6, Math.ceil(elementCount / 2)));

  // Calculate confidence
  const confidence = Math.min(1, 
    (maxScore > 0 ? 0.4 : 0) +
    (detectedElements.charts || detectedElements.graphs ? 0.2 : 0) +
    (detectedElements.numbers > 3 ? 0.2 : 0) +
    (detectedElements.textBlocks > 0 ? 0.2 : 0)
  );

  return {
    layoutType: layoutType === 'unknown' && maxScore === 0 ? 'mixed' : layoutType,
    detectedElements,
    complexity,
    recommendedStructure: {
      sections,
      flow,
      emphasis,
    },
    confidence,
  };
};

/**
 * Generates layout-specific recommendations
 */
export const getLayoutRecommendations = (analysis: LayoutAnalysis): string[] => {
  const recommendations: string[] = [];

  if (analysis.layoutType === 'comparison') {
    recommendations.push('Use side-by-side layout with clear visual separation');
    recommendations.push('Highlight key differences with contrasting colors');
  } else if (analysis.layoutType === 'timeline') {
    recommendations.push('Use horizontal or vertical timeline with clear progression');
    recommendations.push('Add visual connectors between timeline points');
  } else if (analysis.layoutType === 'process') {
    recommendations.push('Use step-by-step flow with numbered or icon-based progression');
    recommendations.push('Include clear directional indicators (arrows, lines)');
  } else if (analysis.layoutType === 'hierarchical') {
    recommendations.push('Use tree or pyramid structure with clear levels');
    recommendations.push('Emphasize top-level elements with size and color');
  } else if (analysis.layoutType === 'statistical') {
    recommendations.push('Prioritize data visualization with clear charts/graphs');
    recommendations.push('Use color coding for different data categories');
  }

  if (analysis.complexity === 'complex') {
    recommendations.push('Use clear section breaks and visual hierarchy');
    recommendations.push('Consider multi-column layout for better organization');
  }

  if (analysis.recommendedStructure.emphasis === 'visual') {
    recommendations.push('Minimize text, maximize visual impact');
  } else if (analysis.recommendedStructure.emphasis === 'text') {
    recommendations.push('Use clear typography hierarchy and readable fonts');
  }

  return recommendations;
};

