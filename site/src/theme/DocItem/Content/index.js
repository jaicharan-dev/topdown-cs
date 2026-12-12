import React from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import MDXContent from '@theme/MDXContent';
import ShareButton from '@site/src/components/ShareButton';
import CheckpointResume from '@site/src/components/Checkpoint/Resume';
import CompletionBadge from '@site/src/components/CompletionBadge';
import LeetCodeLink from '@site/src/components/LeetCodeLink';
import MarkComplete from '@site/src/components/MarkComplete';

function useSyntheticTitle() {
  const {metadata, frontMatter, contentTitle} = useDoc();
  const shouldRender =
    !frontMatter.hide_title && typeof contentTitle === 'undefined';
  if (!shouldRender) {
    return null;
  }
  return metadata.title;
}

export default function DocItemContent({children}) {
  const syntheticTitle = useSyntheticTitle();
  const {metadata, frontMatter} = useDoc();

  // The manifest keys on the bare frontmatter id (`4-crc-computation`), not
  // on metadata.id, which Docusaurus qualifies with the directory
  // (`cn-problems/4-crc-computation`). generate-content-manifest.js fails the
  // build if any page lacks a unique frontmatter id, so this is always set;
  // the fallback is only for a doc rendered outside that guarantee.
  const contentId =
    frontMatter?.id || metadata?.id?.split('/').pop() || null;

  return (
    <div className={clsx(ThemeClassNames.docs.docMarkdown, 'markdown')}>
      {syntheticTitle && (
        <header className="csf-question-header">
          <Heading as="h1" className="csf-question-header__title">
            {syntheticTitle}
          </Heading>
          {/* Beside the title rather than down with the answer: somebody who
              means to try it first should meet the way out before they have
              read any of the solution. */}
          <div className="csf-question-header__actions">
            {/* First in the row, so the answer to "have I done this?" is
                found before the two links that take you elsewhere. */}
            <CompletionBadge contentId={contentId} />
            <LeetCodeLink />
            <ShareButton
              title={syntheticTitle}
              permalink={metadata.permalink}
            />
          </div>
        </header>
      )}
      {/* Above the page, not below it: it exists to be seen before the
          reader starts scrolling for where they were. */}
      <CheckpointResume />
      <MDXContent>{children}</MDXContent>
      <MarkComplete contentId={contentId} />
    </div>
  );
}
