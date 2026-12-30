/**
 * Pinecone Documents API using the SDK's preview interface.
 *
 * SDK v8.2.0 exposes document operations via pc.preview.index().
 * This handles all API versioning and URL construction internally.
 */

import { Pinecone } from '@pinecone-database/pinecone';

let previewIndex = null;

function getPreviewIndex() {
  if (!previewIndex) {
    if (!process.env.PINECONE_API_KEY) {
      throw new Error('PINECONE_API_KEY is not set');
    }
    const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
    const indexName = process.env.PINECONE_INDEX_NAME || 'rewind-ai';
    previewIndex = pc.preview.index({ name: indexName });
  }
  return previewIndex;
}

/**
 * Upsert documents. Pinecone generates embeddings automatically.
 */
export async function upsertDocuments(documents, namespace = '__default__') {
  const index = getPreviewIndex();
  const result = await index.upsertDocuments(namespace, { documents });
  console.log(`[Pinecone] Upserted ${documents.length} documents`, result);
  return result;
}

/**
 * Search documents using BM25 text search on chunk_text field.
 */
export async function searchDocuments(query, topK = 20, filter = {}, namespace = '__default__') {
  const index = getPreviewIndex();

  console.log(`[Pinecone] Searching namespace="${namespace}" query="${query.substring(0, 50)}..."`);

  const options = {
    scoreBy: [
      { type: 'text', field: 'chunk_text', query },
    ],
    topK,
    includeFields: ['chunk_text', 'videoUrl', 'startTime', 'endTime', 'videoTitle', 'channelName'],
  };

  if (filter && Object.keys(filter).length > 0) {
    options.filter = filter;
  }

  const results = await index.searchDocuments(namespace, options);

  const matches = results?.matches || [];
  console.log(`[Pinecone] Search returned ${matches.length} hits`);
  if (matches.length > 0) {
    console.log(`[Pinecone] First match:`, JSON.stringify(matches[0]).substring(0, 200));
  }

  return matches;
}
