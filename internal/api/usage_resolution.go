package api

import (
	"context"

	"cpa-usage-keeper/internal/entities"
	"cpa-usage-keeper/internal/service"
	"github.com/gin-gonic/gin"
)

// loadUsageResolutionData 为 Request Events 和 Credentials 加载 source 解析所需的全部 usage identities（含软删除）。
// Credentials 端 resolver 会把活跃/已删除分流到独立索引以保留历史可见性，Request Events 下拉自带 IsDeleted 过滤。
func loadUsageResolutionData(
	c *gin.Context,
	usageIdentityProvider service.UsageIdentityProvider,
) ([]entities.UsageIdentity, error) {
	if usageIdentityProvider == nil {
		return []entities.UsageIdentity{}, nil
	}

	return usageIdentityProvider.ListUsageIdentities(c.Request.Context())
}

// loadUsageIdentityResolver 加载包含历史已删除记录的身份解析器，使已删除来源保留品牌图标与别名。
func loadUsageIdentityResolver(ctx context.Context, usageIdentityProvider service.UsageIdentityProvider) (usageIdentityResolver, error) {
	if usageIdentityProvider == nil {
		return usageIdentityResolver{}, nil
	}
	identities, err := usageIdentityProvider.ListUsageIdentities(ctx)
	if err != nil {
		return usageIdentityResolver{}, err
	}
	return newUsageIdentityResolverIncludingDeleted(identities), nil
}
